import { useEffect, useRef, useState } from 'react';
import { LoadingSkeleton, Shimmer } from '../components/common/LoadingSkeleton';

export default function PromoShimmerFrame({ children, className = 'rounded-2xl' }) {
  const content = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let secondFrame;
    let active = true;
    const finish = () => {
      if (active) setReady(true);
    };
    const deadline = window.setTimeout(finish, 4000);
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        const images = [...content.current.querySelectorAll('img')];
        Promise.allSettled(images.map(image => image.decode())).then(() => {
          window.clearTimeout(deadline);
          finish();
        });
      });
    });
    return () => {
      active = false;
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      window.clearTimeout(deadline);
    };
  }, []);

  return (
    <div className={`promo-shimmer-frame relative ${className}`} aria-busy={!ready}>
      <div ref={content} className={ready ? undefined : 'invisible'} inert={!ready}>{children}</div>
      {!ready && <LoadingSkeleton label="Loading promotion" className="pointer-events-none absolute inset-0 rounded-[inherit]">
        <Shimmer variant="media" className="size-full rounded-[inherit] motion-reduce:animate-none" />
      </LoadingSkeleton>}
    </div>
  );
}
