export enum SubjectType {
  User = "user",
  ApiKey = "apikey",
}

export interface Subject {
  type: SubjectType;
  id: string;
}
