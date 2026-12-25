import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import Videos, { type VideoRow } from '../../audio/NativeVideos';
import { Icon } from '../common/Icon';

export const persian = Videos.language() === 'fa';
export function videoText(english: string, fa: string) {
  return persian ? fa : english;
}

export function videoTime(value: number) {
  const seconds = Math.floor(Math.max(0, value) / 1000);
  const pad = (number: number) => String(number).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  return (hours ? hours + ':' : '') + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60);
}

const tr = videoText;

function Cover({ item, featured }: { item: VideoRow; featured: boolean }) {
  const { uri, version } = item;
  const key = uri + ':' + version;
  const [result, setResult] = useState<{ key: string; path: string }>();
  useEffect(() => {
    if (!version) return;
    let current = true;
    Videos.thumbnail(uri, version).then(path => {
      if (current && path) setResult({ key, path });
    }).catch(() => undefined);
    return () => { current = false; };
  }, [uri, version, key]);
  return <View className={featured
    ? 'aspect-video w-full items-center justify-center overflow-hidden bg-white/5'
    : 'h-16 w-24 items-center justify-center overflow-hidden rounded-xl bg-white/10'}>
    {result?.key === key
      ? <Image className="absolute inset-0 h-full w-full" source={{ uri: result.path }} resizeMode="cover"
          onError={() => setResult(previous => previous?.key === key ? undefined : previous)} />
      : !featured && <Icon name="film-outline" size={24} className="text-signal" />}
    {featured && <View className="h-14 w-14 items-center justify-center rounded-full bg-signal">
      <Icon name={item.listening ? 'headset' : 'play'} size={24} className="text-canvas" />
    </View>}
    {item.duration > 0 && <View className="absolute bottom-1.5 right-1.5 rounded-md bg-black/80 px-1.5 py-0.5">
      <Text className="text-xs font-semibold text-white" style={{ writingDirection: 'ltr' }}>{videoTime(item.duration)}</Text>
    </View>}
    {item.duration > 0 && item.position > 0 && !item.completed &&
      <View className="absolute inset-x-0 bottom-0 h-1 bg-white/20" style={{ direction: 'ltr' }}>
        <View className="h-full bg-signal" style={{ width: `${Math.min(100, item.position / item.duration * 100)}%` }} />
      </View>}
  </View>;
}

interface CardProps {
  item: VideoRow;
  featured?: boolean;
  open: () => void;
  remove: (item: VideoRow) => void;
}

export function VideoCard({ item, featured = false, open, remove }: CardProps) {
  const status = item.active
    ? item.listening ? tr('Listen only', 'فقط صدا') : tr('Return to player', 'بازگشت به پخش‌کننده')
    : item.completed ? tr('Watched', 'دیده شده')
    : item.position > 0 && item.duration > item.position
      ? videoTime(item.duration - item.position) + tr(' left', ' باقی‌مانده') : '';
  const subtitle = [status, item.folder || tr('Opened files', 'فایل‌های بازشده')].filter(Boolean).join('  ·  ');
  return <View className={featured ? 'mb-4 overflow-hidden rounded-3xl bg-surface' : 'flex-row items-center py-2'}>
    <Pressable accessibilityRole="button" accessibilityLabel={item.title + ', ' + subtitle}
      onPress={open} className={featured ? 'active:opacity-80' : 'flex-1 flex-row items-center gap-3 active:opacity-80'}>
      <Cover item={item} featured={featured} />
      <View className={featured ? 'gap-1 px-4 py-3 pe-14' : 'flex-1 gap-1'}>
        {featured && <Text className="text-xs font-bold text-signal">
          {item.active ? status : tr('Continue watching', 'ادامه تماشا')}
        </Text>}
        <Text numberOfLines={2} className={featured ? 'text-lg font-bold text-white' : 'font-semibold text-white'}>
          {item.title}
        </Text>
        {(!featured || !item.active) && <Text numberOfLines={1} className="text-xs text-quiet">{subtitle}</Text>}
      </View>
    </Pressable>
    {item.updated > 0 && !item.active && <Pressable accessibilityRole="button"
      accessibilityLabel={tr('Remove from history: ', 'حذف از سابقه: ') + item.title}
      className={featured ? 'absolute bottom-3 end-1 h-12 w-12 items-center justify-center'
        : 'h-12 w-12 items-center justify-center'} onPress={() => remove(item)}>
      <Icon name="ellipsis-horizontal" size={20} className="text-quiet" />
    </Pressable>}
  </View>;
}
