import { Image, View } from 'react-native';

import { Icon } from './Icon';

interface ArtworkProps {
  uri?: string | null;
  size?: number;
  kind?: 'album' | 'playlist' | 'artist';
}

export function Artwork({ uri, size = 50, kind = 'album' }: ArtworkProps) {
  return (
    <View
      className="items-center justify-center overflow-hidden bg-slate-800"
      style={{ width: size, height: size, borderRadius: kind === 'artist' ? size / 2 : size / 5 }}
    >
      <Icon
        name={kind === 'artist' ? 'person' : kind === 'playlist' ? 'list' : 'musical-notes'}
        className="text-overtone"
        size={size * 0.46}
      />
      {(uri?.startsWith('content://media/') || uri?.startsWith('file:///')) && (
        <Image
          source={{ uri }}
          className="absolute inset-0"
          resizeMethod="resize"
          fadeDuration={0}
          accessible={false}
        />
      )}
    </View>
  );
}
