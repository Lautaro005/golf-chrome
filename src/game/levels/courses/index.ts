import type { CourseDef, CourseId } from '../types';
import { valle } from './valle';
import { orbita } from './orbita';

export const COURSES: Record<CourseId, CourseDef> = { valle, orbita };
export const COURSE_LIST: CourseDef[] = [valle, orbita];

export function getCourse(id: CourseId): CourseDef {
  return COURSES[id] ?? valle;
}
