import TrackPlayer, {
  AndroidAudioContentType,
  AppKilledPlaybackBehavior,
  Capability,
  type PlayerOptions,
} from 'react-native-track-player';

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

function configurePlayback() {
  return TrackPlayer.updateOptions({
    android: {
      appKilledPlaybackBehavior: AppKilledPlaybackBehavior.ContinuePlayback,
      alwaysPauseOnInterruption: false,
      audioOffload: false,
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
  await configurePlayback();
}
