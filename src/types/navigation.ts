import type { Collection } from './library';

export type LibraryStackParams = {
  Discover: undefined;
  Search: undefined;
  Library: undefined;
  Videos: undefined;
  Collection: Collection;
  Settings: undefined;
};

export type Destination = 'Discover' | 'Library' | 'Videos' | 'Search';
