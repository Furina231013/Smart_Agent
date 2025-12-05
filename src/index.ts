import ChatOpenAI from "./ChatOpenAI.js";
import MCPClient from "./MCPClients.js";
import Agent from "./Agent.js";
import EmbeddingRetrievers from "./EmbeddingRetrivers.js";
import path from "path";
import fs from "fs";

const currentDir = process.cwd();

// const fetchMCP = new MCPClient('fetch', 'uvx', ['mcp-server-fetch']);
// const fileMCP = new MCPClient('file', 'npx', ["-y", "@modelcontextprotocol/server-filesystem", currentDir]);

async function main() {
    const prompt = `告诉我Antonette的信息,先从我给你的上下文中找到相关信息,总结后创作一个关于她的故事,形成一段文字描述,要求包含她的基本信息和故事`;
    const contexts = await retrieveContext(prompt);
    
    const agent = new Agent('deepseek-chat', [], '', contexts.join('\n'));
    await agent.init();
    const response = await agent.invoke(prompt);
    console.log("\nFinal Response:", response);
}

async function retrieveContext(prompt: string) {
    // RAG
    const embeddingRetriver = new EmbeddingRetrievers('BAAI/bge-m3');
    const knowLedgeDir = path.join(process.cwd(), 'knowledge/users');
    const files = fs.readdirSync(knowLedgeDir);
    for (const file of files) {
        const content = fs.readFileSync(path.join(knowLedgeDir, file), 'utf-8');
        await embeddingRetriver.embedDocument(content);
    }
    const contexts = await embeddingRetriver.retrieve(prompt);
    console.log('Retrieved contexts:', contexts);
    return contexts;
}

main();