import { Tool } from "@modelcontextprotocol/sdk/types.js";
import { log } from "console";
import { OpenAI } from "openai";
import 'dotenv/config';

export interface ToolCall {
    id: string;
    function: {
        name: string,
        arguments: string,
    }
}

export default class ChatOpenAI {
    private llm: OpenAI
    private model: string
    private messages: OpenAI.Chat.ChatCompletionMessageParam[] = []
    private tools: Tool[]

    constructor(model: string, systemPrompt: string = '', tools: Tool[] = [], context: string = '') {
        this.llm = new OpenAI({
            apiKey: process.env.OPENAI_API_KEY,
            baseURL: process.env.OPENAI_API_BASE_URL,
        });
        this.model = model;
        this.tools = tools;
        if (systemPrompt) {
            this.messages.push({ role: 'system', content: systemPrompt });
        }
        if (context) {
            this.messages.push({ role: 'user', content: context });
        }
        console.log("ChatOpenAI instance created");
    }

    async chat(prompt?: string) {
        console.log("Generating chat completion...");
        if (prompt) {
            this.messages.push({ role: 'user', content: prompt });
        }
        const stream = await this.llm.chat.completions.create({
            model: this.model,
            messages: this.messages,
            stream: true,
            // 从mcp的tool type转换成openai的function call格式
            tools: this.getToolsDefinitions(),
        });
        let content = '';
        let toolCalls : ToolCall[] = []
        console.log('Response')
        for await (const chunk of stream) {
            const delta = chunk.choices[0].delta;
            if (delta.content) {
                const contentChunk = delta.content || '';
                content += contentChunk;
                process.stdout.write(contentChunk);
            }
            if (delta.tool_calls) {
                for (const toolCall of delta.tool_calls) {
                    if (toolCall.index < 0 || toolCall.index === null || toolCall.index === undefined || !toolCall) continue;
                    // 第一次收到一个toolCall
                    while (toolCalls.length <= toolCall.index) {
                        toolCalls.push({
                            id: '',
                            function: {
                                name: '',
                                arguments: '',
                            }
                        });
                    }
                    // console.log('toolCalls num:', toolCalls.length, ' current index:', toolCall.index);
                    let currentCall = toolCalls[toolCall.index];
                    if (toolCall.id) {
                        currentCall.id += toolCall.id;
                    }
                    if (toolCall.function?.name) {
                        currentCall.function.name += toolCall.function.name;
                    }
                    if (toolCall.function?.arguments) {
                        currentCall.function.arguments += toolCall.function.arguments;
                    }
                }
            }
        }
        this.messages.push({ role: 'assistant', content, tool_calls: toolCalls.map(call => ({
            type: 'function' as const,
            id: call.id,
            function: call.function,
        })) });
        return { content, toolCalls}
    }

    public appendToolResult(toolCallId: string, toolResult: string) {
        console.log(`Appending tool result for tool call ID: ${toolCallId}`);
        this.messages.push({ role: 'tool', content: toolResult, tool_call_id: toolCallId });
    }

    private getToolsDefinitions() {
        return this.tools.map(tool => ({
            type: 'function' as const,
            function: {
                name: tool.name,
                description: tool.description,
                parameters: tool.inputSchema,
            }
        }));
    }
}