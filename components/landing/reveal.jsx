'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Slides its content in the first time it scrolls into view.
 * The hidden start state is in globals.css, so it never applies without JavaScript or motion.
 */
export function Reveal({ as: Tag = 'div', className, ...props }) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setInView(true);
        observer.disconnect();
      },
      { threshold: 0.2 },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return <Tag ref={ref} data-reveal={inView ? 'in' : 'out'} className={cn(className)} {...props} />;
}
