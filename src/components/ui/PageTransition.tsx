import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface PageTransitionProps {
  routeKey: string;
  children: React.ReactNode;
}

/**
 * Weighted editorial page transition evoking turning a heavy comic folio page.
 */
export const PageTransition: React.FC<PageTransitionProps> = ({ routeKey, children }) => {
  const reduced = useReducedMotion();

  return (
    <motion.div
      key={routeKey}
      initial={reduced ? false : { opacity: 0, y: 10, scale: 0.994 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduced ? undefined : { opacity: 0, y: -6, scale: 0.996 }}
      transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
      style={{ willChange: 'transform, opacity' }}
    >
      {children}
    </motion.div>
  );
};
