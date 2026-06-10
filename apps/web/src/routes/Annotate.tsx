import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useSchema } from '../lib/useSchema';
import { AnnotationWorkspace } from '../features/annotate/AnnotationWorkspace';

export function Annotate() {
  const { pairId } = useParams<{ pairId: string }>();
  const { data: schema } = useSchema();
  const { data, isLoading, error } = useQuery({
    queryKey: ['pair', pairId],
    queryFn: () => api.pair(pairId!),
    enabled: !!pairId,
  });

  if (isLoading || !schema) return <div className="p-8 text-gray-500">Ladowanie pary...</div>;
  if (error) return <div className="p-8 text-red-400">{(error as Error).message}</div>;
  if (!data) return <div className="p-8 text-gray-500">Brak danych pary.</div>;

  return (
    <AnnotationWorkspace
      key={data.pair.id}
      pair={data.pair}
      annotation={data.annotation}
      schema={schema}
    />
  );
}
