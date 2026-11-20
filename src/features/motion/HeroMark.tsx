import { headers } from 'next/headers';

// The Zillions Z above the home hero, drawn in along its own line (the reference platform release 48, line drawing).
// Once a session, decided by an inline script before the first paint; under reduced motion or the Pause animations
// control the mark shows at once. The box is the mark's own size, so nothing shifts.
const KEY = 'zil-hero-draw';
const script = `try{var h=document.documentElement;if(!h.dataset.moDraw&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&h.dataset.motion!=='reduced'&&!sessionStorage.getItem('${KEY}')){h.dataset.moDraw='play';sessionStorage.setItem('${KEY}','1')}}catch(e){}`;

export async function HeroMark({ className = '' }: { className?: string }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <script nonce={nonce} dangerouslySetInnerHTML={{ __html: script }} />
      <svg className={`mo-draw zil-mark ${className}`.trim()} viewBox="0 0 40 48" width={40} height={48} aria-hidden="true" data-testid="hero-mark" style={{ ['--mo-draw-ms' as string]: '1100ms' }}>
        <path className="zil-mark__line" d="M4 8h32L4 40h32" fill="none" stroke="rgb(var(--brand-accent-on-dark))" strokeWidth={6} strokeLinecap="square" pathLength={1} />
      </svg>
    </>
  );
}
