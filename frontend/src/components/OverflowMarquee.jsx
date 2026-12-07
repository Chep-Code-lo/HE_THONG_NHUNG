import { useEffect, useRef, useState } from 'react';

/**
 * Keeps compact dashboard cards readable without making every card wider.
 * Animation is enabled only when the rendered text is wider than its slot.
 */
export default function OverflowMarquee({
  children,
  className = '',
  contentClassName = '',
  enabled = true,
  label
}) {
  const containerRef = useRef(null);
  const contentRef = useRef(null);
  const [distance, setDistance] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return undefined;

    let frameId;
    const measure = () => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => {
        const overflow = Math.ceil(content.scrollWidth - container.clientWidth);
        setDistance(Math.max(0, overflow));
      });
    };

    measure();
    const observer = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(measure);
    observer?.observe(container);
    observer?.observe(content);
    window.addEventListener('resize', measure);

    return () => {
      cancelAnimationFrame(frameId);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [children]);

  const isOverflowing = enabled && distance > 1;

  return (
    <span
      ref={containerRef}
      className={`overflow-marquee ${isOverflowing ? 'is-overflowing' : ''} ${className}`}
      style={isOverflowing ? { '--overflow-marquee-distance': `-${distance}px` } : undefined}
      title={label}
    >
      <span ref={contentRef} className={`overflow-marquee__content ${contentClassName}`}>
        {children}
      </span>
    </span>
  );
}
