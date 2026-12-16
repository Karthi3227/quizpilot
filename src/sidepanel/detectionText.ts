import type { DetectionState, InvalidReason } from '../detection/detectionTypes';
import type { DetectionSnapshot } from '../session/detectionSession';
import type { SessionSnapshot } from '../session/sessionTypes';

export type Tone = 'neutral' | 'busy' | 'good' | 'warn' | 'bad';

const STATE_TEXT: Readonly<Record<DetectionState, readonly [string, Tone, string]>> = {
  IDLE: ['Monitoring', 'busy', 'Checking this page…'],
  STOPPED: ['Monitoring', 'busy', 'Checking this page…'],
  OBSERVING: [
    'Waiting for question',
    'busy',
    'No question detected yet. QuizPilot is monitoring the authorized practice session.',
  ],
  QUESTION_OPEN: [
    'Timed question open',
    'busy',
    'Choose your own answer on the page. The suggestion appears when the options close.',
  ],
  QUESTION_DETECTED: [
    'Question detected',
    'busy',
    'Question detected. Waiting for answer options...',
  ],
  WAITING_FOR_OPTIONS: [
    'Waiting for options',
    'busy',
    'Question detected. Waiting for answer options...',
  ],
  QUESTION_READY: ['Question ready', 'good', 'Question and options extracted successfully.'],
  QUESTION_UPDATED: [
    'Question ready',
    'good',
    'Question and options extracted successfully. The options changed on the page.',
  ],
  QUESTION_INVALID: ['No valid question', 'warn', 'Unable to extract a valid MCQ from this page.'],
  ERROR: ['Detection error', 'bad', 'Unable to extract a valid MCQ from this page.'],
};

export const REASON_TEXT: Readonly<Record<InvalidReason, string>> = {
  EMPTY_QUESTION: 'Options were found, but no question text.',
  QUESTION_TOO_SHORT: 'The question text is too short.',
  QUESTION_TOO_LONG: 'The question text is too long.',
  OPTIONS_MISSING: 'No answer options have appeared. Still watching for them.',
  TOO_MANY_OPTIONS: 'There are too many options for a multiple-choice question.',
  OPTION_TOO_LONG: 'An answer option is too long.',
  NOT_MULTIPLE_CHOICE: 'This question asks for a typed answer.',
};

export interface DetectionDescription {
  label: string;
  tone: Tone;
  message: string;
}

/** The status shown while a session is running. */
export function describeDetection(
  session: SessionSnapshot,
  detection: DetectionSnapshot,
): DetectionDescription {
  if (session.state === 'PAUSED') {
    return {
      label: 'Monitoring paused',
      tone: 'neutral',
      message: 'QuizPilot is not reading the page. Resume to continue.',
    };
  }
  if (session.pageStatus === 'DISCONNECTED') {
    return {
      label: 'Page disconnected',
      tone: 'warn',
      message: 'The page was reloaded or changed, so it is not being read right now.',
    };
  }
  if (detection.supported === false) {
    return {
      label: 'Unsupported page',
      tone: 'warn',
      message: 'QuizPilot does not recognise a quiz on this page, so nothing is read.',
    };
  }
  const [label, tone, message] = STATE_TEXT[detection.state];
  return {
    label,
    tone,
    message: detection.reason ? `${message} ${REASON_TEXT[detection.reason]}` : message,
  };
}
