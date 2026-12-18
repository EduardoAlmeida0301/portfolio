import { toNodeHandler } from "../_lib/node.js";
import { route } from "../_lib/runtime.js";

export default toNodeHandler(route((api) => api.adminHistory));
