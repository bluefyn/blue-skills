// blue plugin: skills/add-mcp-tool/templates/tool.template.ts
// Replace <Domain>, <domain>, <toolName>, <Scope>, <RepositoryMethod> and the schema fields.
import { Injectable, OnModuleInit } from '@nestjs/common';
import { z } from 'zod';
import { AgentApiKeyScope } from '@bluefyn/auth';
import { /* <DomainRepository> */ } from '@bluefyn/domain';
import { ToolRegistryService } from '../tool-registry.service';

const InputSchema = z.object({
  // TODO: fields
  limit: z.number().int().min(1).max(200).default(50),
  cursor: z.string().optional(),
});

@Injectable()
export class /* <Domain> */Tool implements OnModuleInit {
  constructor(
    private readonly registry: ToolRegistryService,
    // private readonly repo: <DomainRepository>,
  ) {}

  public onModuleInit() {
    this.registry.register({
      name: '/* <toolName> */',
      description: '/* one-line description of what the tool does */',
      inputSchema: InputSchema,
      requiredScope: AgentApiKeyScope./* <Scope> */,
      rateLimit: { windowMs: 60_000, max: 60 },
      handler: async (args, ctx) => {
        // return this.repo.<RepositoryMethod>(ctx.clientId, args);
        return { items: [], nextCursor: null };
      },
      rowCount: (r: { items: unknown[] }) => r.items.length,
    });
  }
}
