import React from 'react';
import { StatusBadge } from '@/components/ui/status-badge';
import { CheckCircle2, PauseCircle } from 'lucide-react';

interface ScholarshipTypeStatusBadgeProps {
  isActive: boolean;
  className?: string;
}

export function ScholarshipTypeStatusBadge({
  isActive,
  className = '',
}: ScholarshipTypeStatusBadgeProps) {
  return (
    <StatusBadge
      label={isActive ? 'เปิดใช้งาน' : 'ปิดการใช้งาน'}
      variant={isActive ? 'success' : 'neutral'}
      icon={isActive ? CheckCircle2 : PauseCircle}
      className={className}
    />
  );
}
