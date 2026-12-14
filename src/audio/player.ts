import TrackPlayer, {
  AndroidAudioContentType,
  AppKilledPlaybackBehavior,
  Capability,
  type PlayerOptions,
} from 'react-native-track-player';

import type { Track } from '../types/library';

const options: PlayerOptions & { androidHandleAudioBecomingNoisy: boolean; androidWakeMode: number } = {
  androidAudioContentType: AndroidAudioContentType.Music,
  androidHandleAudioBecomingNoisy: true,
  androidWakeMode: 1,
  autoHandleInterruptions: true,
  autoUpdateMetadata: true,
};

const capabilities = [
  Capability.Play,
  Capability.Pause,
  Capability.SkipToNext,
  Capability.SkipToPrevious,
  Capability.SeekTo,
];

export function configurePlayback(shuffle: boolean) {
  return TrackPlayer.updateOptions({
    android: {
      appKilledPlaybackBehavior: AppKilledPlaybackBehavior.ContinuePlayback,
      alwaysPauseOnInterruption: false,
      audioOffload: false,
      shuffle,
    },
    capabilities,
    notificationCapabilities: capabilities,
    progressUpdateEventInterval: 1,
  });
}

export async function setupPlayer() {
  try {
    await TrackPlayer.setupPlayer(options);
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'player_already_initialized')) {
      throw error;
    }
  }
  await configurePlayback(false);
}

export function toPlayerTrack(track: Track) {
  if (!track.uri.startsWith('content://media/')) {
    throw new Error('Expected a local MediaStore track.');
  }
  return {
    mediaId: track.id,
    url: track.uri,
    title: track.title,
    artist: track.artist,
    album: track.album,
    artwork: track.albumArtUri?.startsWith('content://media/') ? track.albumArtUri : undefined,
    duration: track.duration / 1000,
  };
}
