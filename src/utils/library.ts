import type { Collection } from '../types/library';

export function formatDuration(milliseconds: number) {
  'worklet';
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function collectionTitle(item: Collection) {
  switch (item.kind) {
    case 'album': return item.album;
    case 'folder': return item.folder.split('/').filter(Boolean).pop() ?? item.folder;
    case 'artist': return item.artist;
    case 'smart':
    case 'playlist': return item.name;
  }
}

export function countLabel(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}
