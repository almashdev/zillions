import { readInputs, runModel } from '@/features/investors/model';
import { modelWorkbook } from '@/features/investors/workbook';
import { XLSX_TYPE } from '@/lib/xlsx';
import type { ModelData } from '@/server/investors';
import { currentStaff, door } from '@/server/session';

export const dynamic = 'force-dynamic';
// The company model as an Excel workbook: the same run as Money > Model.
export async function GET() {
  const staff = await currentStaff();
  if (!staff || !['admin', 'finance'].includes(staff.role)) return new Response('Not found', { status: 404 });
  const d = await door<ModelData>(staff, 'staff_read', 'finance_model', {});
  const inputs = readInputs(d.inputs), now = new Date();
  const bytes = modelWorkbook(runModel(d.actuals, inputs, d.investors), inputs, now);
  return new Response(new Uint8Array(bytes), { headers: { 'content-type': XLSX_TYPE, 'content-disposition': `attachment; filename="zillions-model-${now.toISOString().slice(0, 10)}.xlsx"`, 'cache-control': 'private, no-store' } });
}
