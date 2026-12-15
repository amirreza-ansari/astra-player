import type { Collection } from './library';

export type LibraryStackParams = {
  Discover: undefined;
  Search: undefined;
  Library: undefined;
  Collection: Collection;
  Settings: undefined;
};

export type Destination = 'Discover' | 'Library' | 'Search';
