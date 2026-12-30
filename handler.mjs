import { validTiming, publish } from './lib/timing.js';

export async function processRecording(event, env, send) {
  if (event?.type !== 'race.recorded' || !validTiming(event.data)) {
    return { accepted: false };
  }
  const { run, splits } = event.data;
  await publish(env, 'race.timed', { run, splits }, send);
  return { accepted: true };
}

export default async function handler(event) {
  return processRecording(event, process.env);
}
