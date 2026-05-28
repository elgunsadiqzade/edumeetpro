export type Role = 'student' | 'teacher' | 'admin';
export type User = { id: string; name: string; email: string; role: Role };
export type MeetingOwner = string | { _id?: string; id?: string; name?: string; email?: string; role?: Role };
export type Meeting = {
  _id: string;
  title: string;
  code: string;
  owner?: MeetingOwner;
  active: boolean;
  drawingAllowed: boolean;
  allowedDrawUserIds?: string[];
  createdAt: string;
};
export type Upload = { _id: string; originalName: string; filename: string; path: string; extension: string; kind?: 'model' | 'image3d'; size: number; createdAt: string };
