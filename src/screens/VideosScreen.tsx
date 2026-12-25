import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, Linking, PermissionsAndroid, Platform, Pressable, Text, TextInput, View } from 'react-native';
import Videos, { type VideoRow } from '../audio/NativeVideos';
import { Icon } from '../components/common/Icon';
import { persian, VideoCard, videoText as tr } from '../components/player/VideoCard';

export { videoText } from '../components/player/VideoCard';

const permission = PermissionsAndroid.PERMISSIONS;
const read = Number(Platform.Version) >= 33 ? permission.READ_MEDIA_VIDEO : permission.READ_EXTERNAL_STORAGE;
const partial = permission.READ_MEDIA_VISUAL_USER_SELECTED;
const supportsPartial = Number(Platform.Version) >= 34;
const tabs = [tr('All', 'همه'), tr('Folders', 'پوشه‌ها'), tr('Continue', 'ادامه تماشا')];
const sorts = [tr('Newest', 'جدیدترین'), tr('Name', 'نام'), tr('Longest', 'طولانی‌ترین'), tr('Recently watched', 'آخرین تماشا')];
const folderName = (name: string) => name || tr('Opened files', 'فایل‌های بازشده');
const byActivity = (first: VideoRow, second: VideoRow) =>
  Number(second.active) - Number(first.active) || second.updated - first.updated;

interface Folder {
  path: string;
  count: number;
}

export function VideosScreen() {
  const [rows, setRows] = useState<VideoRow[]>([]);
  const [query, setQuery] = useState('');
  const term = useDeferredValue(query.trim().toLocaleLowerCase());
  const [tab, setTab] = useState(0);
  const [sort, setSort] = useState<number>();
  const [sorting, setSorting] = useState(false);
  const [folder, setFolder] = useState<string>();
  const [access, setAccess] = useState<'loading' | 'all' | 'some' | 'none'>('loading');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const list = useRef<FlashListRef<VideoRow | Folder>>(null);
  const opening = useRef(false);
  const refresh = useCallback(async () => {
    const token = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const [data, full, selected] = await Promise.all([
        Videos.scan(), PermissionsAndroid.check(read), supportsPartial && PermissionsAndroid.check(partial),
      ]);
      if (generation.current === token) {
        setAccess(full ? 'all' : selected ? 'some' : 'none');
        setRows(data);
      }
    } catch {
      if (generation.current === token) {
        setError(tr('Could not scan videos. Pull down to retry.', 'اسکن انجام نشد. برای تلاش دوباره به پایین بکشید.'));
      }
    } finally {
      if (generation.current === token) setBusy(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        opening.current = false;
        void refresh();
      }
    });
    const playback = Videos.onVideoChanged(() => {
      if (AppState.currentState === 'active') void refresh();
    });
    return () => { generation.current++; playback.remove(); sub.remove(); };
  }, [refresh]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sorting) setSorting(false);
      else if (folder !== undefined) setFolder(undefined);
      else if (query) setQuery('');
      else return false;
      return true;
    });
    return () => back.remove();
  }, [folder, query, sorting]);

  const request = async () => {
    try {
      const grants = await PermissionsAndroid.requestMultiple(supportsPartial ? [read, partial] : [read]);
      await refresh();
      if (grants[read] === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN &&
          grants[partial] !== PermissionsAndroid.RESULTS.GRANTED) {
        Alert.alert(tr('Video access', 'دسترسی به ویدیوها'),
          tr('Choose videos in Android settings or use Open file.', 'ویدیوها را در تنظیمات اندروید انتخاب کنید یا فایل باز کنید.'), [
            { text: tr('Cancel', 'لغو'), style: 'cancel' },
            { text: tr('Settings', 'تنظیمات'), onPress: () => void Linking.openSettings().catch(() => undefined) },
          ]);
      }
    } catch {
      setError(tr('Access unavailable. Use Open file.', 'دسترسی ممکن نیست. از باز کردن فایل استفاده کنید.'));
    }
  };

  const order = sort ?? (tab === 2 ? 3 : 0);
  const folders = tab === 1 && folder === undefined;
  const { data, featured, ordered } = useMemo<{
    data: Folder[] | VideoRow[]; featured?: VideoRow; ordered: VideoRow[];
  }>(() => {
    const filtered = rows.filter(row =>
      (folder === undefined || row.folder === folder) &&
      (tab !== 2 || row.active || (!row.completed && row.position > 0)) &&
      (!term || (row.title + ' ' + row.folder).toLocaleLowerCase().includes(term)));
    if (folders) {
      const counts = new Map<string, number>();
      for (const row of filtered) counts.set(row.folder, (counts.get(row.folder) ?? 0) + 1);
      const groups = Array.from(counts, ([path, count]) => ({ path, count }))
        .sort((first, second) => folderName(first.path).localeCompare(folderName(second.path)));
      return { data: groups, ordered: [], featured: undefined };
    }
    filtered.sort((first, second) => {
      if (order === 1) return first.title.localeCompare(second.title);
      if (order === 2) return second.duration - first.duration;
      if (order === 3) return byActivity(first, second);
      return second.added - first.added;
    });
    const featured = tab === 0 && !term ? filtered.reduce<VideoRow | undefined>((best, item) => {
      if (!item.active && (item.completed || item.position <= 0)) return best;
      return !best || byActivity(item, best) < 0 ? item : best;
    }, undefined) : undefined;
    const data = featured ? filtered.filter(item => item !== featured) : filtered;
    return { data, featured, ordered: featured ? [featured, ...data] : data };
  }, [rows, term, tab, folder, folders, order]);

  const open = async (item?: VideoRow) => {
    if (opening.current) return;
    opening.current = true;
    const index = item ? ordered.indexOf(item) : -1;
    const following = index < 0 ? [] : ordered.slice(index + 1, index + 101).map(({ uri, title }) => ({ uri, title }));
    try {
      await Videos.open(item?.uri ?? null, following);
    } catch {
      setError(tr('Unable to open player. Try again.', 'پخش‌کننده باز نشد. دوباره تلاش کنید.'));
    } finally {
      opening.current = false;
    }
  };

  const remove = (item: VideoRow) => {
    Alert.alert(tr('Remove from history?', 'از سابقه حذف شود؟'),
      tr('This clears the saved position and keeps the video file.', 'موقعیت ذخیره‌شده پاک می‌شود و فایل باقی می‌ماند.'), [
        { text: tr('Cancel', 'لغو'), style: 'cancel' },
        { text: tr('Remove', 'حذف'), style: 'destructive', onPress: () => {
          Videos.removeHistory(item.uri).then(refresh).catch(() =>
            setError(tr('Stop playback before removing history.', 'ابتدا پخش را متوقف کنید.')));
        } },
      ]);
  };

  return <View className="flex-1 bg-canvas px-4 pt-2" style={{ direction: persian ? 'rtl' : 'ltr' }}>
    <View className="mb-3 flex-row items-center justify-between gap-2">
      <Text className="shrink text-3xl font-bold text-white">{tr('Videos', 'ویدیوها')}</Text>
      <Pressable accessibilityRole="button" onPress={() => void open()}
        className="min-h-12 flex-row items-center gap-2 rounded-full bg-surface px-4">
        <Icon name="folder-open-outline" size={19} className="text-signal" />
        <Text className="font-bold text-signal">{tr('Open file', 'باز کردن فایل')}</Text>
      </Pressable>
    </View>
    <View className="min-h-12 flex-row items-center gap-2 rounded-2xl bg-surface ps-3">
      <Icon name="search-outline" size={19} className="text-quiet" />
      <TextInput value={query} onChangeText={setQuery} placeholder={tr('Search videos and folders', 'جستجوی ویدیو و پوشه')}
        accessibilityLabel={tr('Search videos', 'جستجوی ویدیو')} style={{ textAlign: persian ? 'right' : 'left' }}
        className="min-h-12 flex-1 text-base text-white placeholder:text-quiet" />
      {!!query && <Pressable accessibilityRole="button" accessibilityLabel={tr('Clear', 'پاک کردن')}
        className="h-12 w-12 items-center justify-center" onPress={() => setQuery('')}>
        <Icon name="close-circle" size={20} className="text-quiet" />
      </Pressable>}
      {!folders && <Pressable accessibilityRole="button" accessibilityState={{ expanded: sorting }}
        accessibilityLabel={tr('Sort by: ', 'مرتب‌سازی: ') + sorts[order]}
        className="h-12 w-12 items-center justify-center" onPress={() => {
          if (!sorting) list.current?.scrollToOffset({ offset: 0, animated: false });
          setSorting(!sorting);
        }}>
        <Icon name="swap-vertical" size={20} className="text-signal" />
      </Pressable>}
    </View>
    <View className="my-1 flex-row items-center">
      {tabs.map((name, index) => <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: tab === index }}
        className="min-h-12 flex-1 items-center justify-center"
        onPress={() => { setTab(index); setFolder(undefined); setSorting(false); setSort(undefined); }}>
        <Text className={tab === index ? 'text-center font-bold text-signal' : 'text-center font-semibold text-quiet'}>{name}</Text>
        {tab === index && <View className="absolute bottom-0.5 h-0.5 w-6 rounded-full bg-signal" />}
      </Pressable>)}
    </View>
    {!!error && <Text accessibilityRole="alert" className="py-2 text-white">{error}</Text>}
    <FlashList<VideoRow | Folder> ref={list} key={JSON.stringify([tab, folder, order])} data={data}
      keyExtractor={item => 'path' in item ? 'folder:' + item.path : item.uri}
      refreshing={busy} onRefresh={refresh} keyboardShouldPersistTaps="handled"
      getItemType={item => 'path' in item ? 'folder' : 'video'}
      ListHeaderComponent={<View>
        {sorting && !folders && <View className="mb-3 flex-row flex-wrap rounded-2xl bg-surface p-1">
          {sorts.map((name, index) => <Pressable key={name} accessibilityRole="radio"
            accessibilityState={{ checked: order === index }} className="min-h-12 w-1/2 justify-center px-3"
            onPress={() => { setSort(index); setSorting(false); }}>
            <Text className={order === index ? 'font-bold text-signal' : 'text-white'}>{name}</Text>
          </Pressable>)}
        </View>}
        {access !== 'loading' && access !== 'all' &&
          <Pressable accessibilityRole="button" onPress={() => void request()}
            className="mb-3 min-h-12 flex-row items-center gap-2 rounded-2xl bg-surface px-3 py-2">
            <Icon name="add-circle-outline" className="text-signal" size={20} />
            <Text className="flex-1 text-signal">{access === 'some'
              ? tr('Manage selected videos', 'مدیریت ویدیوهای انتخابی')
              : tr('Choose videos for the library', 'انتخاب ویدیوها برای کتابخانه')}</Text>
          </Pressable>}
        {folder !== undefined && <Pressable accessibilityRole="button" onPress={() => setFolder(undefined)}
          className="min-h-12 flex-row items-center gap-2">
          <Icon name={persian ? 'chevron-forward' : 'chevron-back'} size={20} className="text-signal" />
          <Text numberOfLines={1} className="flex-1 font-semibold text-signal">{folderName(folder)}</Text>
        </Pressable>}
        {featured && <VideoCard featured item={featured} open={() => void open(featured)} remove={remove} />}
        {data.length > 0 && <Text className="mb-1 mt-2 text-xs font-semibold text-quiet">
          {folders ? tabs[1] : sorts[order]}  ·  {data.length}
        </Text>}
      </View>}
      ListEmptyComponent={featured ? null : <Text className="py-10 text-center text-base text-quiet">{busy
        ? tr('Loading…', 'بارگیری…') : term ? tr('No matches. Try another name.', 'نام دیگری را امتحان کنید.')
        : tab === 2 ? tr('Unfinished videos appear here.', 'ویدیوهای نیمه‌تمام اینجا نمایش داده می‌شوند.')
        : tr('No videos here. Open a local file to begin.', 'ویدیویی نیست. یک فایل محلی باز کنید.')}</Text>}
      renderItem={({ item }) => 'path' in item
        ? <Pressable accessibilityRole="button" onPress={() => setFolder(item.path)}
            className="min-h-16 flex-row items-center gap-3">
            <View className="h-12 w-12 items-center justify-center rounded-2xl bg-surface">
              <Icon name="folder-outline" size={22} className="text-signal" />
            </View>
            <Text numberOfLines={2} className="flex-1 font-semibold text-white">{folderName(item.path)}</Text>
            <Text className="text-quiet">{item.count}</Text>
            <Icon name={persian ? 'chevron-back' : 'chevron-forward'} size={16} className="text-quiet" />
          </Pressable>
        : <VideoCard item={item} open={() => void open(item)} remove={remove} />} />
  </View>;
}
