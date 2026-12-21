import {WebWorkerMLCEngineHandler} from "https://esm.run/@mlc-ai/web-llm@0.2.89";
const h=new WebWorkerMLCEngineHandler();onmessage=m=>h.onmessage(m);
