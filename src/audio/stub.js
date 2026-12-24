// AUDIO stub (ENGINE-owned fallback): silent implementation of the AUDIO contract.
const handle = () => ({ stop() { }, setVolume() { }, setPos() { }, setRate() { } });
export default async function createAudio() {
  return {
    stub: true, names: [], MELODY: [6, 8, 7, 3, 6, 5, 4, 3],
    unlock() { }, update() { }, play: handle, loop: handle, footstep() { }, setAmbience() { }, setWeather() { },
    setTension() { }, setPower() { }, stinger() { }, say() { return 0; }, heartbeat() { }, thunder() { }, muffle() { },
    setMaster() { }, setVolumes() { }, preload() { }, chime() { },
  };
}
