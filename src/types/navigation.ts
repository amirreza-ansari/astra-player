import type { Collection } from './library';

export type RootStackParams = {
  Browse: undefined;
  Player: undefined;
};

export type LibraryStackParams = {
  Library: undefined;
  Collection: Collection;
};
