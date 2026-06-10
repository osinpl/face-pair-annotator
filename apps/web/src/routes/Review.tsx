import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { AuthImage } from '../components/AuthImage';
import { useSchema } from '../lib/useSchema';
import type { ReviewDecision } from '@fpa/shared';

export function Review() {
  const queryClient = useQueryClient();
  const { data: schema } = useSchema();
  const { data: queue, isLoading } = useQuery({
    queryKey: ['reviewQueue'],
    queryFn: api.reviewQueue,
  });
  const [comment, setComment] = useState('');

  const mutation = useMutation({
    mutationFn: (body: { annotationId: string; decision: ReviewDecision; comment?: string }) =>
      api.review(body),
    onSuccess: async () => {
      setComment('');
      await queryClient.invalidateQueries({ queryKey: ['reviewQueue'] });
    },
  });

  if (isLoading || !schema) return <div className="p-6 text-gray-500">Ladowanie...</div>;

  const regionLabel = (id: string) =>
    schema.faceRegions.find((r) => r.id === id)?.label ?? id;
  const emotionLabel = (id: string | null) =>
    id ? schema.emotions.find((e) => e.id === id)?.label ?? id : '-';

  const item = queue?.[0];

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center mb-4">
        <h1 className="text-lg font-semibold">Recenzja</h1>
        <span className="ml-auto text-sm text-gray-400">{queue?.length ?? 0} w kolejce</span>
      </div>

      {!item && <div className="text-gray-500">Brak anotacji do recenzji.</div>}

      {item && (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
          <div className="text-sm text-gray-400 mb-3">
            Autor: <b className="text-gray-200">{item.author.name}</b> ({item.author.email})
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <figure>
              <AuthImage
                url={item.pair.originalUrl}
                alt="original"
                className="w-full rounded border border-gray-800 bg-gray-950 min-h-40"
              />
              <figcaption className="text-xs text-gray-500 mt-1">Oryginal</figcaption>
            </figure>
            <figure>
              <AuthImage
                url={item.pair.modifiedUrl}
                alt="modified"
                className="w-full rounded border border-gray-800 bg-gray-950 min-h-40"
              />
              <figcaption className="text-xs text-gray-500 mt-1">Zmodyfikowany</figcaption>
            </figure>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm mb-4">
            <ul className="space-y-1 text-gray-300">
              <li>Roznice (Krok 1): <b>{item.annotation.step1HasDifferences ? 'TAK' : 'NIE'}</b></li>
              <li>Naturalnosc (Krok 2): <b>{item.annotation.step2Naturalness ?? '-'}</b></li>
              <li>
                Zmiana emocji (Krok 3): <b>{item.annotation.step3EmotionChanged ? 'TAK' : 'NIE'}</b>
                {item.annotation.step3EmotionChanged && (
                  <span className="text-gray-400">
                    {' '}
                    ({emotionLabel(item.annotation.step3EmotionFrom)} →{' '}
                    {emotionLabel(item.annotation.step3EmotionTo)})
                  </span>
                )}
              </li>
              <li>
                Globalna ekspresja: <b>{item.annotation.globalExpression ? 'TAK' : 'NIE'}</b>
              </li>
            </ul>
            <div>
              <div className="text-gray-400 text-xs mb-1">
                Obszary ({item.annotation.regions.length}):
              </div>
              <ul className="text-xs text-gray-300 space-y-1 max-h-32 overflow-auto">
                {item.annotation.regions.map((r, i) => (
                  <li key={i}>
                    {r.type === 'BBOX' ? '▭' : '⬡'} {regionLabel(r.faceRegion)}
                    {r.isQualityArtifact && <span className="text-yellow-500"> (jakosc)</span>}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Komentarz (opcjonalny, wymagany przy odrzuceniu)"
            className="w-full mb-3 px-3 py-2 rounded bg-gray-800 border border-gray-700 text-sm"
            rows={2}
          />

          <div className="flex gap-2">
            <button
              onClick={() =>
                mutation.mutate({
                  annotationId: item.annotation.id,
                  decision: 'APPROVED',
                  comment: comment || undefined,
                })
              }
              className="px-4 py-2 rounded bg-green-700 hover:bg-green-600 text-sm font-medium"
            >
              Zatwierdz
            </button>
            <button
              onClick={() =>
                mutation.mutate({
                  annotationId: item.annotation.id,
                  decision: 'REJECTED',
                  comment: comment || undefined,
                })
              }
              className="px-4 py-2 rounded bg-red-700 hover:bg-red-600 text-sm font-medium"
            >
              Odrzuc (do poprawy)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
