import { useEffect, useState } from 'react';
import type { TaskSchema } from '@fpa/shared';
import { useAnnotationStore } from '../../store/annotationStore';
import { RegionTools } from './RegionTools';

function Choice({
  active,
  onClick,
  children,
  color,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  color?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded text-sm border ${
        active
          ? `${color ?? 'bg-blue-600'} border-transparent text-white`
          : 'bg-gray-800 border-gray-700 text-gray-300 hover:border-gray-500'
      }`}
    >
      {children}
    </button>
  );
}

export function StepPanel({ schema }: { schema: TaskSchema }) {
  const {
    step1,
    step2,
    step3,
    emotionFrom,
    emotionTo,
    setStep1,
    setStep2,
    setStep3,
    setEmotion,
  } = useAnnotationStore();

  const [current, setCurrent] = useState(1);

  // Visible steps depend on answers (sequential, conditional).
  const visible = [1, 2];
  if (step1 === true) visible.push(3);
  if (step1 === true && step3 !== null) visible.push(4);

  // Auto-advance to the furthest step the answers justify (works for both
  // mouse and keyboard answers, and resumes a saved annotation).
  useEffect(() => {
    let target = 1;
    if (step1 !== null) target = 2;
    if (step1 === true && step2 !== null) target = 3;
    if (step1 === true && step2 !== null && step3 !== null) target = 4;
    setCurrent(target);
  }, [step1, step2, step3]);

  // Keep current within the visible range.
  const safeCurrent = visible.includes(current) ? current : visible[visible.length - 1];
  const idx = visible.indexOf(safeCurrent);
  const canBack = idx > 0;
  const canForward = idx < visible.length - 1;

  const finished =
    (step1 === false && step2 !== null) ||
    (step1 === true && step2 !== null && step3 === false);

  return (
    <div className="space-y-4 text-sm">
      {/* Progress breadcrumbs */}
      <div className="flex items-center gap-2">
        {visible.map((s) => (
          <button
            key={s}
            onClick={() => setCurrent(s)}
            className={`w-7 h-7 rounded-full text-xs font-medium flex items-center justify-center border ${
              s === safeCurrent
                ? 'bg-blue-600 border-transparent text-white'
                : 'bg-gray-800 border-gray-700 text-gray-400'
            }`}
          >
            {s}
          </button>
        ))}
        <span className="text-xs text-gray-500 ml-1">
          krok {idx + 1} z {visible.length}
        </span>
      </div>

      {/* Step 1 */}
      {safeCurrent === 1 && (
        <section>
          <div className="text-gray-200 font-medium mb-2">1. {schema.steps.step1.label}</div>
          <div className="flex gap-2">
            <Choice active={step1 === true} onClick={() => setStep1(true)} color="bg-green-700">
              TAK <kbd>T</kbd>
            </Choice>
            <Choice active={step1 === false} onClick={() => setStep1(false)} color="bg-red-700">
              NIE <kbd>N</kbd>
            </Choice>
          </div>
        </section>
      )}

      {/* Step 2 */}
      {safeCurrent === 2 && (
        <section>
          <div className="text-gray-200 font-medium mb-2">2. {schema.steps.step2.label}</div>
          <div className="flex flex-col gap-2">
            {schema.naturalnessScale.map((opt) => (
              <Choice key={opt.value} active={step2 === opt.value} onClick={() => setStep2(opt.value)}>
                <span className="font-semibold mr-1">{opt.value}</span>
                <span className="text-xs opacity-80">{opt.label}</span>
              </Choice>
            ))}
          </div>
        </section>
      )}

      {/* Step 3 */}
      {safeCurrent === 3 && (
        <section>
          <div className="text-gray-200 font-medium mb-2">3. {schema.steps.step3.label}</div>
          <div className="flex gap-2 mb-3">
            <Choice active={step3 === true} onClick={() => setStep3(true)} color="bg-green-700">
              TAK <kbd>T</kbd>
            </Choice>
            <Choice active={step3 === false} onClick={() => setStep3(false)} color="bg-red-700">
              NIE <kbd>N</kbd>
            </Choice>
          </div>
          {step3 === true && (
            <div className="flex items-center gap-2 text-xs">
              <select
                className="bg-gray-800 border border-gray-700 rounded px-2 py-1"
                value={emotionFrom ?? ''}
                onChange={(e) => setEmotion(e.target.value || null, emotionTo)}
              >
                <option value="">z (emocja, opcj.)</option>
                {schema.emotions.map((em) => (
                  <option key={em.id} value={em.id}>
                    {em.label}
                  </option>
                ))}
              </select>
              <span>→</span>
              <select
                className="bg-gray-800 border border-gray-700 rounded px-2 py-1"
                value={emotionTo ?? ''}
                onChange={(e) => setEmotion(emotionFrom, e.target.value || null)}
              >
                <option value="">na (emocja, opcj.)</option>
                {schema.emotions.map((em) => (
                  <option key={em.id} value={em.id}>
                    {em.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>
      )}

      {/* Step 4: areas of change */}
      {safeCurrent === 4 && <RegionTools schema={schema} />}

      {finished && safeCurrent !== 4 && (
        <div className="text-xs text-green-500">
          Gotowe — zapisz i przejdz dalej (Enter).
        </div>
      )}

      {/* Navigation */}
      <div className="flex gap-2 pt-1">
        <button
          onClick={() => canBack && setCurrent(visible[idx - 1])}
          disabled={!canBack}
          className="px-3 py-1 rounded bg-gray-800 border border-gray-700 text-xs disabled:opacity-40"
        >
          ← Wstecz
        </button>
        <button
          onClick={() => canForward && setCurrent(visible[idx + 1])}
          disabled={!canForward}
          className="px-3 py-1 rounded bg-gray-800 border border-gray-700 text-xs disabled:opacity-40"
        >
          Dalej →
        </button>
      </div>
    </div>
  );
}
