import * as vscode from 'vscode';
import { convertMarkdownToSgml } from './converter/sgmlRenderer';

export class SgmlPreviewPanel {
    public static currentPanel: SgmlPreviewPanel | undefined;
    private static readonly viewType = 'sgmlPreview';

    private readonly panel: vscode.WebviewPanel;
    private documentUri: string;
    private currentSgml: string = '';
    private disposables: vscode.Disposable[] = [];

    public static createOrShow(
        extensionUri: vscode.Uri,
        document: vscode.TextDocument,
        column: vscode.ViewColumn
    ) {
        // Если панель уже существует, показываем её
        if (SgmlPreviewPanel.currentPanel) {
            SgmlPreviewPanel.currentPanel.panel.reveal(column);
            SgmlPreviewPanel.currentPanel.update(document);
            return;
        }

        // Создаем новую панель
        const panel = vscode.window.createWebviewPanel(
            SgmlPreviewPanel.viewType,
            'SGML Preview',
            column,
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: [extensionUri]
            }
        );

        SgmlPreviewPanel.currentPanel = new SgmlPreviewPanel(
            panel,
            document,
            extensionUri
        );
    }

    public static getCurrentPanel(): SgmlPreviewPanel | undefined {
        return SgmlPreviewPanel.currentPanel;
    }

    public static dispose() {
        if (SgmlPreviewPanel.currentPanel) {
            SgmlPreviewPanel.currentPanel.panel.dispose();
            SgmlPreviewPanel.currentPanel = undefined;
        }
    }

    private constructor(
        panel: vscode.WebviewPanel,
        document: vscode.TextDocument,
        private readonly extensionUri: vscode.Uri
    ) {
        this.panel = panel;
        this.documentUri = document.uri.toString();

        // Устанавливаем начальное содержимое
        this.update(document);

        // Слушаем изменения видимости панели
        this.panel.onDidDispose(() => this.dispose(), null, this.disposables);

        // Обрабатываем сообщения от webview
        this.panel.webview.onDidReceiveMessage(
            message => {
                switch (message.command) {
                    case 'copy':
                        vscode.env.clipboard.writeText(this.currentSgml);
                        vscode.window.showInformationMessage('SGML copied to clipboard');
                        break;
                }
            },
            null,
            this.disposables
        );
    }

    public getDocumentUri(): string {
        return this.documentUri;
    }

    public update(document: vscode.TextDocument) {
        this.documentUri = document.uri.toString();
        const markdown = document.getText();

        try {
            this.currentSgml = convertMarkdownToSgml(markdown);
            const displayName = this.getDisplayName(document);
            this.panel.webview.html = this.getHtmlContent(this.currentSgml, displayName);
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            this.panel.webview.html = this.getErrorHtml(errorMessage);
        }
    }

    private getDisplayName(document: vscode.TextDocument): string {
        const relative = vscode.workspace.asRelativePath(document.uri, false);
        // Если файл вне workspace, asRelativePath вернёт исходный абсолютный путь —
        // в этом случае показываем только имя файла, чтобы заголовок не съехал.
        if (relative === document.uri.fsPath) {
            const parts = document.uri.fsPath.split(/[\\/]/);
            return parts[parts.length - 1];
        }
        return relative;
    }

    public copySgmlToClipboard() {
        vscode.env.clipboard.writeText(this.currentSgml);
        vscode.window.showInformationMessage('SGML copied to clipboard');
    }

    private dispose() {
        SgmlPreviewPanel.currentPanel = undefined;

        this.panel.dispose();

        while (this.disposables.length) {
            const disposable = this.disposables.pop();
            if (disposable) {
                disposable.dispose();
            }
        }
    }

    private getHtmlContent(sgml: string, fileName: string): string {
        const config = vscode.workspace.getConfiguration('mdToSgml');
        const indentSize = config.get<number>('indentSize', 2);

        // Экранируем HTML
        const escapedSgml = sgml
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');

        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SGML Preview</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
            font-size: 13px;
            line-height: 1.6;
            color: var(--vscode-editor-foreground);
            background-color: var(--vscode-editor-background);
            padding: 0;
            margin: 0;
        }
        
        .header {
            position: sticky;
            top: 0;
            background-color: var(--vscode-editorGroupHeader-tabsBackground);
            border-bottom: 1px solid var(--vscode-editorGroup-border);
            padding: 8px 16px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 12px;
            z-index: 10;
        }

        .header-title {
            font-size: 12px;
            color: var(--vscode-foreground);
            opacity: 0.8;
            min-width: 0;
            flex: 1 1 auto;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .header-actions {
            display: flex;
            gap: 8px;
            flex-shrink: 0;
        }
        
        .btn {
            background-color: var(--vscode-button-background);
            color: var(--vscode-button-foreground);
            border: none;
            padding: 4px 12px;
            font-size: 11px;
            cursor: pointer;
            border-radius: 2px;
            transition: background-color 0.2s;
        }
        
        .btn:hover {
            background-color: var(--vscode-button-hoverBackground);
        }
        
        .btn:active {
            transform: translateY(1px);
        }
        
        .content {
            padding: 16px;
        }
        
        pre {
            margin: 0;
            white-space: pre-wrap;
            word-wrap: break-word;
            tab-size: ${indentSize};
            background: transparent;
        }
        
        code {
            font-family: inherit;
            font-size: inherit;
            background: transparent;
        }
        
        /* Подсветка синтаксиса SGML */
        .sgml-tag {
            color: var(--vscode-debugTokenExpression-name);
        }
        
        .sgml-attribute {
            color: var(--vscode-debugTokenExpression-string);
        }
        
        .sgml-text {
            color: var(--vscode-editor-foreground);
        }
        
        .line-numbers {
            display: inline-block;
            width: 40px;
            text-align: right;
            margin-right: 16px;
            color: var(--vscode-editorLineNumber-foreground);
            user-select: none;
        }
        
    </style>
</head>
<body>
    <div class="header">
        <div class="header-title" title="${fileName}">📄 ${fileName} → SGML</div>
        <div class="header-actions">
            <button class="btn" onclick="copyToClipboard()">📋 Copy SGML</button>
            <button class="btn" onclick="downloadSgml()">💾 Download</button>
        </div>
    </div>
    
    <div class="content">
        <pre><code>${this.addLineNumbers(escapedSgml)}</code></pre>
    </div>

    <script>
        const vscode = acquireVsCodeApi();
        
        function copyToClipboard() {
            vscode.postMessage({ command: 'copy' });
        }
        
        function downloadSgml() {
            const sgml = ${JSON.stringify(sgml)};
            const blob = new Blob([sgml], { type: 'text/sgml' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = '${fileName.split(/[\\/]/).pop()!.replace(/\.md$/, '.sgml')}';
            a.click();
            URL.revokeObjectURL(url);
        }
    </script>
</body>
</html>`;
    }

    private getErrorHtml(errorMessage: string): string {
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SGML Preview Error</title>
    <style>
        body {
            font-family: var(--vscode-font-family);
            color: var(--vscode-errorForeground);
            background-color: var(--vscode-editor-background);
            padding: 20px;
        }
        
        .error-container {
            background-color: var(--vscode-inputValidation-errorBackground);
            border: 1px solid var(--vscode-inputValidation-errorBorder);
            border-radius: 4px;
            padding: 16px;
        }
        
        h2 {
            margin-top: 0;
        }
        
        pre {
            background-color: var(--vscode-textCodeBlock-background);
            padding: 12px;
            border-radius: 4px;
            overflow-x: auto;
        }
    </style>
</head>
<body>
    <div class="error-container">
        <h2>⚠️ Conversion Error</h2>
        <p>Failed to convert Markdown to SGML:</p>
        <pre>${errorMessage}</pre>
    </div>
</body>
</html>`;
    }

    private addLineNumbers(text: string): string {
        const lines = text.split('\n');
        return lines
            .map((line, index) => {
                const lineNum = (index + 1).toString().padStart(3, ' ');
                return `<span class="line-numbers">${lineNum}</span>${line}`;
            })
            .join('\n');
    }
}
