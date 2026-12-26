# No index.ts and no barrel files

- Never create a file named `index.ts`.
- Never create a barrel file, meaning a file that exists only to re-export things from other files.
- Don't re-export from a normal module either (`export ... from`). Import from the file that defines the thing.
