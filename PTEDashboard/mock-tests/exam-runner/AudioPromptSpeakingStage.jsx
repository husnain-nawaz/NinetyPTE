import { useState } from 'react';
import PearsonAudioClipPlayer from './PearsonAudioClipPlayer';
import SpeakingRecorderWidget from './SpeakingRecorderWidget';

export default function AudioPromptSpeakingStage({
  promptSpeechText, playDuration = 4, postClipPrepSeconds = 0, recordSeconds = 15,
  sideImage, darkMode, initialCompleted, staffReview, secondsLeft, onRecordingBusy, onCompleteRecording,
}) {
  const [clipDone, setClipDone] = useState(Boolean(initialCompleted));

  const rightPanelContent = (
    <div className="space-y-9 flex flex-col items-center">
      {!initialCompleted && (
        <PearsonAudioClipPlayer
          promptSpeechText={promptSpeechText}
          delaySeconds={5}
          playDuration={playDuration}
          onCompletePlayback={() => setClipDone(true)}
        />
      )}
      <SpeakingRecorderWidget ready={clipDone} prepSeconds={postClipPrepSeconds} recordSeconds={recordSeconds}
        secondsLeft={secondsLeft} darkMode={darkMode} initialCompleted={initialCompleted} staffReview={staffReview}
        onRecordingBusy={onRecordingBusy} onCompleteRecording={onCompleteRecording} />
    </div>
  );

  if (sideImage) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-8 pt-2">
        <div className="md:col-span-6 flex justify-center md:justify-start">
          <div className="p-2 rounded-xs bg-white shadow-sm border border-slate-200/70">
            <img
              src={sideImage.src}
              alt={sideImage.alt}
              className={
                sideImage.isIcon
                  ? 'w-56 h-56 p-3 object-contain'
                  : 'w-full max-w-[420px] max-h-[300px] object-cover'
              }
            />
          </div>
        </div>
        <div className="md:col-span-6 flex justify-center">{rightPanelContent}</div>
      </div>
    );
  }

  return rightPanelContent;
}
