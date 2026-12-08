import { Render } from '@puckeditor/core';
import { puckConfig } from './puckConfig';

export default function PuckPageContent({ data }) {
  return <Render config={puckConfig} data={data} />;
}
