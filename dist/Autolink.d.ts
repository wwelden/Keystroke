interface Autolink {
    text: string;
    url: string;
    length: number;
}
export declare function autolink(line: string, index: number, closer?: string): Autolink | undefined;
export {};
