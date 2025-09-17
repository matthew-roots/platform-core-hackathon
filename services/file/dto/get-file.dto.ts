import { MinLen } from "encore.dev/validate";

export interface GetFileDto {
    fileId: string & MinLen<1>;
}
