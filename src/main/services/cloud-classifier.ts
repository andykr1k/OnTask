import {
  CloudClassifier,
  ClassificationContext,
  ClassificationResult,
  DEFAULT_OPENAI_MODEL
} from '@shared/types';

interface OpenAIClassifierConfig {
  apiKey?: string;
  model?: string;
}

interface OpenAIResponse {
  output?: Array<{
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  }>;
}

const extractResponseText = (payload: OpenAIResponse): string => {
  return (
    payload.output
      ?.flatMap((item) => item.content ?? [])
      .map((item) => item.text ?? '')
      .join('\n') ?? ''
  ).trim();
};

export class DisabledCloudClassifier implements CloudClassifier {
  async classify(): Promise<null> {
    return null;
  }
}

export class OpenAICloudClassifier implements CloudClassifier {
  private apiKey?: string;
  private model = DEFAULT_OPENAI_MODEL;

  constructor(config: OpenAIClassifierConfig = {}) {
    this.updateConfig(config);
  }

  updateConfig(config: OpenAIClassifierConfig): void {
    this.apiKey = config.apiKey?.trim() || undefined;
    this.model = config.model?.trim() || DEFAULT_OPENAI_MODEL;
  }

  async classify(context: ClassificationContext): Promise<ClassificationResult | null> {
    if (!this.apiKey || !context.screenshotBase64) {
      return null;
    }

    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: this.model,
        input: [
          {
            role: 'user',
            content: [
              {
                type: 'input_text',
                text: [
                  'Classify whether the user is on one of the listed tasks.',
                  'Return JSON only.',
                  `Active tasks: ${JSON.stringify(context.tasks.map((task) => ({
                    id: task.id,
                    title: task.title,
                    priority: task.priority
                  })))}.`,
                  `Active app: ${context.appName}.`,
                  `Window title: ${context.windowTitle}.`,
                  'Allowed status values: on_task, off_task, uncertain.',
                  'If status is on_task, include the matching taskId.'
                ].join(' ')
              },
              {
                type: 'input_image',
                image_url: `data:image/png;base64,${context.screenshotBase64}`
              }
            ]
          }
        ],
        text: {
          format: {
            type: 'json_schema',
            name: 'focus_classification',
            schema: {
              type: 'object',
              additionalProperties: false,
              properties: {
                status: {
                  type: 'string',
                  enum: ['on_task', 'off_task', 'uncertain']
                },
                taskId: {
                  type: ['string', 'null']
                },
                confidence: {
                  type: 'number'
                },
                rationale: {
                  type: 'string'
                }
              },
              required: ['status', 'taskId', 'confidence', 'rationale']
            }
          }
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Cloud classification failed with ${response.status}.`);
    }

    const payload = (await response.json()) as OpenAIResponse;
    const rawText = extractResponseText(payload);
    if (!rawText) {
      return null;
    }

    const parsed = JSON.parse(rawText) as {
      status: ClassificationResult['status'];
      taskId: string | null;
      confidence: number;
      rationale: string;
    };

    return {
      status: parsed.status,
      taskId: parsed.taskId,
      confidence: parsed.confidence,
      rationale: parsed.rationale,
      classifierSource: 'cloud'
    };
  }
}
