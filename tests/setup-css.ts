/** Node cannot load the stylesheets the UI modules import. No test reads them this way, so they load empty. */
import { registerHooks } from "node:module";

registerHooks({
  load: (url, context, next) =>
    url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context),
});
