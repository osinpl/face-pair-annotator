import { useQuery } from '@tanstack/react-query';
import type { TaskSchema } from '@fpa/shared';
import { api } from './api';

export function useSchema() {
  return useQuery<TaskSchema>({
    queryKey: ['schema'],
    queryFn: api.schema,
    staleTime: Infinity,
  });
}
