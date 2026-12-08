import { PUCK_BASE_PREVIEW_PARAM } from './puckEditorRoute';

export default function BuiltInPagePreview({ path }) {
  return (
    <details open className="border-b border-slate-200 bg-white text-slate-800">
      <summary className="cursor-pointer bg-slate-50 px-5 py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cyan-600">
        Existing page <span className="ml-2 text-xs font-normal text-slate-600">View only</span>
      </summary>
      <iframe
        src={`${path}?${PUCK_BASE_PREVIEW_PARAM}=1`}
        title="Existing public page content"
        className="block h-[440px] w-full border-0"
      />
    </details>
  );
}
