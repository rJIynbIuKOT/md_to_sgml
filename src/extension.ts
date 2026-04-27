import * as vscode from 'vscode';
import { SgmlPreviewPanel } from './preview';

export function activate(context: vscode.ExtensionContext) {
    console.log('=== Markdown to SGML Preview extension is now active ===');
    
    // Выводим все зарегистрированные команды для отладки
    vscode.commands.getCommands(true).then(commands => {
        const ourCommands = commands.filter(cmd => cmd.startsWith('md-to-sgml'));
        console.log('Already registered md-to-sgml commands:', ourCommands);
    });

    // Команда для открытия preview в текущей колонке
    console.log('Registering command: md-to-sgml.openPreview');
    const openPreview = vscode.commands.registerCommand(
        'md-to-sgml.openPreview',
        () => {
            console.log('Command executed: md-to-sgml.openPreview');
            const editor = vscode.window.activeTextEditor;
            if (editor && editor.document.languageId === 'markdown') {
                SgmlPreviewPanel.createOrShow(
                    context.extensionUri,
                    editor.document,
                    vscode.ViewColumn.Active
                );
            } else {
                vscode.window.showWarningMessage(
                    'Please open a Markdown file to preview as SGML'
                );
            }
        }
    );

    // Команда для открытия preview сбоку
    console.log('Registering command: md-to-sgml.openPreviewToSide');
    const openPreviewToSide = vscode.commands.registerCommand(
        'md-to-sgml.openPreviewToSide',
        () => {
            console.log('Command executed: md-to-sgml.openPreviewToSide');
            const editor = vscode.window.activeTextEditor;
            if (editor && editor.document.languageId === 'markdown') {
                SgmlPreviewPanel.createOrShow(
                    context.extensionUri,
                    editor.document,
                    vscode.ViewColumn.Beside
                );
            } else {
                vscode.window.showWarningMessage(
                    'Please open a Markdown file to preview as SGML'
                );
            }
        }
    );

    // Команда для копирования SGML в буфер обмена
    console.log('Registering command: md-to-sgml.copySgml');
    const copySgml = vscode.commands.registerCommand(
        'md-to-sgml.copySgml',
        () => {
            console.log('Command executed: md-to-sgml.copySgml');
            const editor = vscode.window.activeTextEditor;
            if (editor && editor.document.languageId === 'markdown') {
                const panel = SgmlPreviewPanel.getCurrentPanel();
                if (panel) {
                    panel.copySgmlToClipboard();
                } else {
                    vscode.window.showWarningMessage(
                        'Please open SGML preview first'
                    );
                }
            }
        }
    );

    // Отслеживаем изменения в документе
    const changeDocumentSubscription = vscode.workspace.onDidChangeTextDocument(
        event => {
            const config = vscode.workspace.getConfiguration('mdToSgml');
            const autoRefresh = config.get<boolean>('autoRefresh', true);

            if (autoRefresh && event.document.languageId === 'markdown') {
                const panel = SgmlPreviewPanel.getCurrentPanel();
                if (panel && panel.getDocumentUri() === event.document.uri.toString()) {
                    panel.update(event.document);
                }
            }
        }
    );

    // Отслеживаем изменение активного редактора
    const changeEditorSubscription = vscode.window.onDidChangeActiveTextEditor(
        editor => {
            if (editor && editor.document.languageId === 'markdown') {
                const panel = SgmlPreviewPanel.getCurrentPanel();
                if (panel) {
                    panel.update(editor.document);
                }
            }
        }
    );

    // Отслеживаем изменения конфигурации
    const changeConfigSubscription = vscode.workspace.onDidChangeConfiguration(
        event => {
            if (event.affectsConfiguration('mdToSgml')) {
                const panel = SgmlPreviewPanel.getCurrentPanel();
                if (panel) {
                    const editor = vscode.window.activeTextEditor;
                    if (editor && editor.document.languageId === 'markdown') {
                        panel.update(editor.document);
                    }
                }
            }
        }
    );

    context.subscriptions.push(
        openPreview,
        openPreviewToSide,
        copySgml,
        changeDocumentSubscription,
        changeEditorSubscription,
        changeConfigSubscription
    );
    
    console.log('=== All commands registered successfully ===');
    
    // Проверяем, что команды действительно зарегистрированы
    setTimeout(() => {
        vscode.commands.getCommands(true).then(commands => {
            const ourCommands = commands.filter(cmd => cmd.startsWith('md-to-sgml'));
            console.log('Registered md-to-sgml commands after activation:', ourCommands);
        });
    }, 1000);
}

export function deactivate() {
    SgmlPreviewPanel.dispose();
}
