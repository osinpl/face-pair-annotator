import type { TaskSchema } from '@fpa/shared';

const SHORTCUTS: [string, string][] = [
  ['T / N', 'TAK / NIE dla aktywnego pytania (Krok 1, potem Krok 3)'],
  ['1 / 2 / 3', 'Krok 2: ocena naturalnosci'],
  ['B / P', 'Narzedzie: bbox / polygon (po odpowiedzi na 3 pytania)'],
  ['Q W E R T ...', 'Wybor regionu twarzy (po odpowiedzi na 3 pytania)'],
  ['K', 'Przelacz tag jakosci'],
  ['Spacja (przytrzymaj)', 'Przesuwanie obrazu (pan)'],
  ['Scroll', 'Zoom do punktu'],
  ['+ / -', 'Zoom'],
  ['[ / ]', 'Jasnosc -/+'],
  [', / .', 'Kontrast -/+'],
  ['O', 'Przelacz tryb nakladki'],
  ['Dwuklik', 'Zakoncz polygon'],
  ['Del', 'Usun zaznaczony ksztalt'],
  ['Ctrl+Z / Ctrl+Shift+Z', 'Cofnij / ponow'],
  ['F', 'Pelny ekran'],
  ['Enter', 'Zapisz i nastepna para'],
  ['Esc', 'Anuluj rysowanie'],
  ['?', 'Pokaz/ukryj pomoc'],
];

export function HelpPanel({ schema, onClose }: { schema: TaskSchema; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-6" onClick={onClose}>
      <div
        className="bg-gray-900 border border-gray-700 rounded-lg max-w-3xl w-full max-h-[85vh] overflow-auto p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center mb-4">
          <h2 className="text-lg font-semibold text-blue-400">Instrukcja i skroty</h2>
          <button onClick={onClose} className="ml-auto px-2 py-1 rounded bg-gray-800 text-sm">
            Zamknij (Esc)
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-6 text-sm">
          <div>
            <h3 className="font-medium text-gray-200 mb-2">Kroki</h3>
            <ul className="space-y-2 text-gray-400 text-xs">
              <li>
                <b className="text-gray-300">1.</b> {schema.steps.step1.help}
              </li>
              <li>
                <b className="text-gray-300">2.</b> {schema.steps.step2.help}
              </li>
              <li>
                <b className="text-gray-300">3.</b> {schema.steps.step3.help}
              </li>
              <li>
                <b className="text-gray-300">4.</b> {schema.steps.step4.help}
              </li>
            </ul>

            <h3 className="font-medium text-gray-200 mt-4 mb-2">
              Przyklady krytycznych znieksztalcen
            </h3>
            <ul className="list-disc list-inside text-gray-400 text-xs space-y-1">
              {schema.distortionExamples.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-medium text-gray-200 mb-2">Skroty klawiszowe</h3>
            <table className="w-full text-xs">
              <tbody>
                {SHORTCUTS.map(([k, d]) => (
                  <tr key={k} className="border-b border-gray-800">
                    <td className="py-1 pr-3 whitespace-nowrap">
                      <kbd>{k}</kbd>
                    </td>
                    <td className="py-1 text-gray-400">{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
