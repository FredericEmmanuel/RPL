import type { StudySession } from "../models/StudySession";

export interface CreateSessionRequest {
  title: string;
  subject: string;
  startTime: string;
  location: string;
  capacity: number;
}

export type UpdateSessionRequest = Partial<CreateSessionRequest>;

export interface LeaveSessionResponse {
  session: StudySession;
}

export interface SessionShareInfo {
  title: string;
  subject: string;
  startTime: string;
  location: string;
  url: string;
  text: string;
}

export type ScheduleFilter = "ALL" | "UPCOMING" | "IN_PROGRESS" | "FINISHED";
export type SessionResponse = StudySession;
export type SessionListResponse = StudySession[];
