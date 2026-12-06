export interface Arguments {
  command: string;
  values: Map<string, string>;
}

/**
 * Reads `<command> --name value --flag` from the arguments of the script. A flag without a value
 * is `true`; an empty value (`--sheets ""`) is a value, not a flag.
 *
 * @param argv - The arguments after the script name.
 * @returns The command and the values of the options.
 */
export const parseArguments = (argv: string[]): Arguments => {
  const [command = '', ...rest] = argv;
  const values = new Map<string, string>();
  rest.forEach((argument, index) => {
    if (argument.startsWith('--')) {
      const next = rest.at(index + 1);
      values.set(argument.slice(2), next !== undefined && !next.startsWith('--') ? next : 'true');
    }
  });
  return { command, values };
};
