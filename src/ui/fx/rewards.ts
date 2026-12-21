/** Gains fly from where the player touched to the bar that counts them (GDD v4 §9). */
import { ITEM_ICONS } from '@/data/assets/itemIcons';
import hudCoin from '@/assets/gen/hud_coin.webp';
import hudStar from '@/assets/gen/hud_star.webp';
import type { GameState } from '@/domain/world/starterWorld';

export type Reward = { kind: 'coin' | 'xp'; count: number } | { kind: 'item'; item: string; count: number };

/** At most this many pictures per reward: a big sale is a shower, not a flood. */
const MOST = 6;
/** A gain counts as the player's doing only this soon after a touch. */
const TOUCH_MS = 1500;

/** What was gained between two states. Spending and passing time give nothing. */
export function rewardsBetween(before: GameState, after: GameState): Reward[] {
  const out: Reward[] = [];
  if (after.currency > before.currency) out.push({ kind: 'coin', count: Math.min(MOST, after.currency - before.currency) });
  if (after.xp > before.xp) out.push({ kind: 'xp', count: Math.min(MOST, after.xp - before.xp) });
  for (const [item, qty] of Object.entries(after.inventory.items)) {
    const gained = qty - (before.inventory.items[item] ?? 0);
    if (gained > 0) out.push({ kind: 'item', item: item.replace('*', ''), count: Math.min(MOST, gained) });
  }
  return out;
}

const TARGET = { coin: '[data-testid="hud-currency"]', xp: '[data-testid="hud-level"]', item: '[data-testid="btn-inventory"]' };
let touched = { x: 0, y: 0, at: -Infinity };

/** Remembers where the last touch was. Returns the cleanup. */
export function watchTouches(): () => void {
  const note = (e: PointerEvent) => {
    touched = { x: e.clientX, y: e.clientY, at: performance.now() };
  };
  window.addEventListener('pointerdown', note, true);
  window.addEventListener('pointerup', note, true);
  return () => {
    window.removeEventListener('pointerdown', note, true);
    window.removeEventListener('pointerup', note, true);
  };
}

export function fly(rewards: Reward[]): void {
  if (performance.now() - touched.at > TOUCH_MS) return;
  rewards.forEach((reward, group) => {
    const target = document.querySelector(TARGET[reward.kind]);
    if (!target) return;
    const to = target.getBoundingClientRect();
    const src = reward.kind === 'item' ? ITEM_ICONS[reward.item] : reward.kind === 'coin' ? hudCoin : hudStar;
    for (let i = 0; i < reward.count; i++) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = '';
      img.className = 'kk-flight';
      img.dataset.testid = `flight-${reward.kind}`;
      document.body.appendChild(img);
      const spread = (i - reward.count / 2) * 14;
      const run = img.animate(
        [
          { transform: `translate(${touched.x - 14}px, ${touched.y - 14}px) scale(0.6)`, opacity: 0.2 },
          { transform: `translate(${touched.x - 14 + spread}px, ${touched.y - 70 - group * 18}px) scale(1.15)`, opacity: 1, offset: 0.35 },
          { transform: `translate(${to.left + to.width / 2 - 14}px, ${to.top + to.height / 2 - 14}px) scale(0.7)`, opacity: 0.9 },
        ],
        { duration: 750, delay: i * 55 + group * 90, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'both' },
      );
      run.onfinish = () => {
        img.remove();
        // the bar that received it gives a small jump
        target.animate([{ scale: '1' }, { scale: '1.14' }, { scale: '1' }], { duration: 160 });
      };
    }
  });
}
