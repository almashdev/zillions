import { DeskView } from '../desk/DeskView';

/** Every /staff page (the site's src/app/staff/**): the page's path, with its query, is what the server describes. */
export function StaffDesk({ path }: { path: string }) { return <DeskView path={path} />; }
