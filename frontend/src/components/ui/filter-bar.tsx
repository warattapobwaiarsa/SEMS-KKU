import React, { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Card } from './card';

export interface FilterBarProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Left side content: status tabs or a short label. */
  left?: ReactNode;
  /** Search input content. Rendered in a fixed-width wrapper. */
  search?: ReactNode;
}

/**
 * Standard filter bar for admin list pages.
 * Keeps the same padding, border, radius and search width on every page.
 */
export function FilterBar({ left, search, className, ...props }: FilterBarProps) {
  return (
    <Card
      className={cn(
        'flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 p-3 shadow-xs',
        className
      )}
      {...props}
    >
      {left}
      {search ? (
        <div className="relative flex-1 max-w-md w-full">{search}</div>
      ) : null}
    </Card>
  );
}
