import MockResponseRecorder from './MockResponseRecorder';

export default function SpeakingRecorderWidget({
  prepSeconds = 12, recordSeconds = 35, ready, secondsLeft, darkMode, initialCompleted,
  staffReview, onRecordingBusy, onCompleteRecording,
}) {
  return (
    <MockResponseRecorder prepSeconds={prepSeconds} recordSeconds={recordSeconds} ready={ready}
      secondsLeft={secondsLeft} darkMode={darkMode} initialCompleted={initialCompleted}
      canStartRecordingEarly={staffReview} onBusy={onRecordingBusy} onRecorded={onCompleteRecording} />
  );
}
