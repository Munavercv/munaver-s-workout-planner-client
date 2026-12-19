import { PlanEditor } from './plan-editor';

export const metadata = { title: 'Edit plan · Planner' };

export default async function PlanEditorPage({ params }) {
  const { id } = await params;
  return <PlanEditor id={id} />;
}
