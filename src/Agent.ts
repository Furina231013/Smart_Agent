import ChatOpenAI from "./ChatOpenAI";
import MCPClient from "./MCPClients";

export default class Agent {
    private mcpClients: MCPClient[];
    private llm: ChatOpenAI | null = null;
    private model: string;
    private systemPrompt: string;
    private context: string;

    constructor(model: string, mcpClients: MCPClient[], systemPrompt: string = '', context: string = '') {
        this.model = model;
        this.mcpClients = mcpClients;
        this.systemPrompt = systemPrompt;
        this.context = context;
    }

    public async init() {
        console.log("Agent initialized with model:", this.model);
        for (const client of this.mcpClients) {
            await client.init();
        }
        const tools = this.mcpClients.flatMap(client => client.getTools());
        this.llm = new ChatOpenAI(this.model, this.systemPrompt, tools, this.context);
    }

    public async close() {
        for await (const client of this.mcpClients) {
            await client.close();
        }
    }

    async invoke(prompt: string) {
        if (!this.llm) {
            throw new Error("LLM not initialized. Call init() first.");
        }
        let response = await this.llm.chat(prompt);
        while (true) {
            // 处理工具调用
            if (response.toolCalls.length > 0) {
                for (const toolCall of response.toolCalls) {
                    const mcp = this.mcpClients.find(mcpClient => mcpClient.getTools().find(tool => tool.name === toolCall.function.name));
                    if (mcp) {
                        console.log(`Invoking tool: ${toolCall.function.name} with arguments: ${toolCall.function.arguments}`);
                        const result = await mcp.callTool(toolCall.function.name, JSON.parse(toolCall.function.arguments));
                        console.log(`Tool result: ${result}`);
                        this.llm.appendToolResult(toolCall.id, JSON.stringify(result));
                    } else {
                        this.llm.appendToolResult(toolCall.id, `Error: No MCP client found for tool ${toolCall.function.name}`);
                        console.error(`No MCP client found for tool: ${toolCall.function.name}`);
                    }
                }
                response = await this.llm.chat();
                continue;
            }
            await this.close();
            return response.content;
        }
    }
}