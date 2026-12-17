export const dynamic = 'force-dynamic';
export async function GET(){return Response.json({now:Date.now(),configured:!!process.env.TWELVE_DATA_API_KEY},{headers:{'Cache-Control':'no-store'}})}
