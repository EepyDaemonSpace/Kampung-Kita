/** A browser refuses audio before the first tap, and says so in the console: so none is made until then. */
import { describe, expect, it, vi } from 'vitest';
import { SoundEngine } from '@/game/audio/soundEngine';

describe('sound before the first tap', () => {
  it('makes no audio context until unlocked', () => {
    const make = vi.fn(() => null);
    const sound = new SoundEngine(null, make);
    sound.play('tap');
    expect(make).not.toHaveBeenCalled();
    sound.unlock();
    expect(make).toHaveBeenCalled();
  });
});
