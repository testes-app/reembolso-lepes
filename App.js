import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, TextInput, ScrollView, TouchableOpacity, Alert, Image, KeyboardAvoidingView, Platform, Dimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as MailComposer from 'expo-mail-composer';
import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import SignatureScreen from 'react-native-signature-canvas';
import { Modal, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width } = Dimensions.get('window');

export default function App() {
  const [categoria, setCategoria] = useState('Compra');
  const [projeto, setProjeto] = useState('');
  const [loading, setLoading] = useState(false);
  const [despesas, setDespesas] = useState([
    { id: '1', data: '', descricao: '', valor: '' },
    { id: '2', data: '', descricao: '', valor: '' },
    { id: '3', data: '', descricao: '', valor: '' }
  ]);
  const [total, setTotal] = useState('0,00');
  const [fotos, setFotos] = useState([]);
  const [signature, setSignature] = useState(null);
  const [showSigModal, setShowSigModal] = useState(false);

  // Carregar dados ao iniciar
  useEffect(() => {
    const carregarDados = async () => {
      try {
        const savedDespesas = await AsyncStorage.getItem('@despesas');
        const savedFotos = await AsyncStorage.getItem('@fotos');
        const savedSignature = await AsyncStorage.getItem('@signature');

        if (savedDespesas) setDespesas(JSON.parse(savedDespesas));
        if (savedFotos) setFotos(JSON.parse(savedFotos));
        if (savedSignature) setSignature(savedSignature);
      } catch (e) {
        console.error('Erro ao carregar dados:', e);
      }
    };
    carregarDados();
  }, []);

  // Salvar dados quando houver mudanças
  useEffect(() => {
    const salvarDados = async () => {
      try {
        await AsyncStorage.setItem('@despesas', JSON.stringify(despesas));
        await AsyncStorage.setItem('@fotos', JSON.stringify(fotos));
        await AsyncStorage.setItem('@categoria', categoria);
        await AsyncStorage.setItem('@projeto', projeto);
        if (signature) await AsyncStorage.setItem('@signature', signature);
      } catch (e) {
        console.error('Erro ao salvar dados:', e);
      }
    };
    salvarDados();
  }, [despesas, fotos, signature]);

  useEffect(() => {
    const soma = despesas.reduce((acc, curr) => {
      const valorLimpo = curr.valor.replace(',', '.');
      const num = parseFloat(valorLimpo) || 0;
      return acc + num;
    }, 0);
    setTotal(soma.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  }, [despesas]);

  const adicionarLinha = () => {
    setDespesas([...despesas, { id: Date.now().toString(), data: '', descricao: '', valor: '' }]);
  };

  const removerLinha = (id) => {
    if (despesas.length > 1) {
      setDespesas(despesas.filter(d => d.id !== id));
    } else {
      setDespesas([{ id: Date.now().toString(), data: '', descricao: '', valor: '' }]);
    }
  };

  const limparFormulario = () => {
    Alert.alert(
      'Limpar Formulário',
      'Tem certeza que deseja apagar todos os dados?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sim, Limpar',
          onPress: async () => {
            setDespesas([
              { id: '1', data: '', descricao: '', valor: '' },
              { id: '2', data: '', descricao: '', valor: '' },
              { id: '3', data: '', descricao: '', valor: '' }
            ]);
            setFotos([]);
            setSignature(null);
            await AsyncStorage.clear();
          },
          style: 'destructive'
        }
      ]
    );
  };

  const atualizarDespesa = (id, campo, valor) => {
    setDespesas(despesas.map(d => d.id === id ? { ...d, [campo]: valor } : d));
  };

  const selecionarFotos = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permissão necessária', 'Precisamos de acesso às suas fotos.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.7,
    });
    if (!result.canceled) {
      setFotos([...fotos, ...result.assets]);
    }
  };

  const removerFoto = (uri) => {
    setFotos(fotos.filter(f => f.uri !== uri));
  };

  const handleSignature = (signature) => {
    setSignature(signature);
    setShowSigModal(false);
  };

  const dataAtual = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

  const gerarPDF = async () => {
    const despesasValidas = despesas.filter(d => d.valor.trim() !== '' && d.descricao.trim() !== '');

    if (despesasValidas.length === 0) {
      Alert.alert('Erro', 'Preencha pelo menos uma linha com descrição e valor.');
      return;
    }

    if (!signature) {
      Alert.alert('Assinatura Necessária', 'Por favor, adicione sua assinatura antes de enviar.');
      return;
    }

    try {
      setLoading(true);

      // 1. Redimensionar e comprimir imagens (Crucial para reduzir tamanho do e-mail)
      const fotosBase64 = await Promise.all(fotos.map(async (f, idx) => {
        try {
          // Redimensionar para no máximo 800px de largura e comprimir para 50%
          const manipResult = await ImageManipulator.manipulateAsync(
            f.uri,
            [{ resize: { width: 800 } }],
            { compress: 0.5, format: ImageManipulator.SaveFormat.JPEG, base64: true }
          );

          return { b64: `data:image/jpeg;base64,${manipResult.base64}`, id: idx + 1 };
        } catch (e) {
          console.error(`Erro ao processar imagem ${idx + 1}:`, e);
          return null;
        }
      }));

      const validFotos = fotosBase64.filter(f => f !== null);

      if (fotos.length > 0 && validFotos.length === 0) {
        Alert.alert('Aviso', 'Algumas fotos não puderam ser carregadas no PDF.');
      }

      // 2. Montar HTML
      const despesasHtml = despesasValidas.map(d => `
        <tr>
          <td style="border: 1px solid #000; padding: 5px;">${d.data}</td>
          <td style="border: 1px solid #000; padding: 5px;">${d.descricao}</td>
          <td style="border: 1px solid #000; padding: 5px; text-align: right;">${d.valor}</td>
        </tr>
      `).join('');

      const linhasExtras = Array(Math.max(0, 12 - despesasValidas.length)).fill(0).map(() => `
        <tr>
          <td style="border: 1px solid #000; padding: 5px; height: 18px;"></td>
          <td style="border: 1px solid #000; padding: 5px; height: 18px;"></td>
          <td style="border: 1px solid #000; padding: 5px; height: 18px;"></td>
        </tr>
      `).join('');

      const fotosHtml = validFotos.map(foto => `
        <div style="page-break-before: always; text-align: center; padding: 40px 20px;">
          <div style="font-weight: bold; margin-bottom: 20px; border-bottom: 3px solid #1e40af; padding-bottom: 10px; color: #1e40af; font-size: 16pt; letter-spacing: 1px;">
            COMPROVANTE ANEXO #${foto.id}
          </div>
          <div style="border: 1px solid #ddd; padding: 10px; background-color: #f9f9f9; display: inline-block; border-radius: 8px;">
            <img src="${foto.b64}" style="max-width: 100%; max-height: 800px; border-radius: 4px;" />
          </div>
        </div>
      `).join('');

      const html = `
        <html>
          <head>
            <style>
              body { font-family: 'Arial', sans-serif; padding: 30px; color: #000; font-size: 10pt; line-height: 1.3; }
              .header { text-align: center; margin-bottom: 25px; border-bottom: 3px solid #111827; padding-bottom: 15px; background-color: #111827; color: #fff; padding-top: 20px; }
              .header-info { text-align: right; margin-bottom: 20px; font-size: 10pt; color: #666; font-weight: bold; }
              .title-bold { font-weight: bold; margin-bottom: 5px; color: #111827; }
              table { width: 100%; border-collapse: collapse; margin-top: 15px; margin-bottom: 15px; border-radius: 8px; overflow: hidden; }
              th { border: 1px solid #e5e7eb; padding: 10px; background-color: #f3f4f6; text-align: center; font-weight: bold; color: #111827; }
              .total-row { font-weight: bold; }
              .legal { font-size: 8pt; margin-top: 20px; }
              .signature { margin-top: 60px; border-top: 1px solid #000; width: 280px; text-align: center; margin-left: auto; margin-right: auto; padding-top: 5px; font-weight: bold; }
              .footer { position: fixed; bottom: 0; width: 100%; text-align: center; font-size: 7.5pt; border-top: 1px solid #000; padding-top: 8px; }
            </style>
          </head>
          <body>
            <div class="header" style="background-color: #fff; color: #000; border-bottom: 6px solid #000; padding-bottom: 10px;">
              <div style="font-size: 26pt; font-weight: bold; color: #666;">A<span style="color: #4A90E2;">V</span>ANÇAR</div>
              <div style="font-size: 10pt;">Associação de Estudos em Políticas Sociais</div>
            </div>

            <div class="header-info">Ribeirão Preto, ${dataAtual}</div>

            <div class="title-bold" style="font-size: 14pt;">NOTA DE REEMBOLSO</div>
            <div class="title-bold" style="font-size: 12pt; margin-top: 5px;">A AVANÇAR ASSOCIAÇÃO DE ESTUDOS EM POLÍTICAS SOCIAIS</div>
            <p>Ref: Relatório para reembolso</p>
            <p>Solicito o reembolso no valor expresso abaixo, referente a despesas com as categorias e projeto informados.</p>
            
            <p><strong>Categoria(s) das despesas:</strong> ${categoria}</p>
            <p><strong>Projeto de referência das despesas (se aplicável):</strong> ${projeto}</p>

            <table>
              <thead>
                <tr>
                  <th style="width: 20%;">Data</th>
                  <th style="width: 55%;">Despesa</th>
                  <th style="width: 25%;">Valor</th>
                </tr>
              </thead>
              <tbody>
                ${despesasHtml}
                ${linhasExtras}
                <tr class="total-row" style="background-color: #fdfdfd;">
                  <td colspan="2" style="border: 1px solid #e5e7eb; padding: 10px; text-align: center; font-weight: bold; font-size: 12pt;">TOTAL</td>
                  <td style="border: 1px solid #e5e7eb; padding: 10px; text-align: right; font-weight: bold; font-size: 12pt; color: #1e40af;">R$ ${total}</td>
                </tr>
              </tbody>
            </table>

            <div style="font-size: 9pt; margin-bottom: 15px;">
              Obs: Para cálculo de combustível, tem-se que o reembolso será R$ 1,30 p/km.
            </div>

            <div class="legal">
              <p>Ainda, declaro estar ciente dos critérios abaixo para pedido de reembolso:</p>
              <p><strong>1. Custos com viagens:</strong> a. Desde que autorizados pelo líder de equipe ou, no caso dos líderes, pelos coordenadores do LEPES; b. Esses gastos incluem despesas com combustível, pedágio e Uber.</p>
              <p><strong>2. Materiais de Campo:</strong> Todas as compras decorrentes da atividade de pesquisa de campo que precisarem ser compradas com urgência.</p>
            </div>

            <div style="text-align: center; font-weight: bold; margin-top: 30px; font-size: 11pt;">COMPROVANTES</div>

            <div style="margin-top: 50px; text-align: center;">
              ${signature ? `<img src="${signature}" style="width: 250px; height: auto;" />` : '<div style="height: 80px;"></div>'}
              <div style="width: 300px; height: 1px; background-color: #000; margin: 0 auto;"></div>
              <div style="margin-top: 5px; font-weight: bold; font-size: 10pt;">ASSINATURA DO SOLICITANTE</div>
              <div style="font-size: 10pt; margin-top: 3px;">Carlos Roberto Cornélio</div>
            </div>

            <div class="footer">
              AVANÇAR - Associação de Estudos em Políticas Sociais
            </div>

            ${fotosHtml}
          </body>
        </html>
      `;

      // 3. Gerar PDF
      const { uri } = await Print.printToFileAsync({ html });

      // 4. Enviar (Tenta e-mail, senão abre Compartilhar)
      const isMailAvailable = await MailComposer.isAvailableAsync();
      if (isMailAvailable) {
        await MailComposer.composeAsync({
          recipients: ['financeiro@avancar.org.br'],
          subject: `Reembolso - ${categoria} - ${projeto}`,
          attachments: [uri],
        });
      } else {
        Alert.alert(
          'PDF Gerado',
          'Não detectamos um app de e-mail pronto. Use o menu abaixo para enviar por WhatsApp ou outro app:',
          [{ text: 'Enviar PDF', onPress: () => Sharing.shareAsync(uri) }]
        );
      }
    } catch (error) {
      console.error('Erro geral:', error);
      Alert.alert('Erro', 'Ocorreu um erro. Tente remover algumas fotos e tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <StatusBar style="light" />
      <ScrollView style={styles.paper} contentContainerStyle={styles.paperContent} showsVerticalScrollIndicator={false}>

        {/* Cabeçalho do Formulário */}
        <View style={styles.formHeader}>
          <Text style={styles.brand}>A<Text style={{ color: '#4A90E2' }}>V</Text>ANÇAR</Text>
          <Text style={styles.subBrand}>Associação de Estudos em Políticas Sociais</Text>
          <View style={styles.headerLine} />
        </View>

        <View style={styles.dateContainer}>
          <Text style={styles.dateText}>Ribeirão Preto, {dataAtual}</Text>
        </View>

        <Text style={styles.formTitle}>NOTA DE REEMBOLSO</Text>
        <Text style={styles.formSubtitle}>A AVANÇAR ASSOCIAÇÃO DE ESTUDOS EM POLÍTICAS SOCIAIS</Text>

        <View style={styles.refSection}>
          <Text style={styles.textRegular}>Ref: Relatório para reembolso</Text>
          <Text style={styles.textRegular}>Solicito o reembolso no valor expresso abaixo, referente a despesas com as categorias e projeto informados.</Text>
        </View>

        {/* Campos de Informação (Fixos conforme solicitado) */}
        <View style={styles.fieldRowFixed}>
          <Text style={styles.fieldLabel}>Categoria(s):</Text>
          <TextInput
            style={styles.fieldInput}
            value={categoria}
            onChangeText={setCategoria}
            placeholder="Ex: Compra, Viagem..."
          />
        </View>

        <View style={styles.fieldRowFixed}>
          <Text style={styles.fieldLabel}>Projeto:</Text>
          <TextInput
            style={styles.fieldInput}
            value={projeto}
            onChangeText={setProjeto}
            placeholder="Nome do projeto"
          />
        </View>

        {/* Tabela de Despesas */}
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <View style={[styles.cell, { width: '20%' }]}><Text style={styles.cellHeaderText}>Data</Text></View>
            <View style={[styles.cell, { width: '55%' }]}><Text style={styles.cellHeaderText}>Despesa</Text></View>
            <View style={[styles.cell, { width: '25%', borderRightWidth: 0 }]}><Text style={styles.cellHeaderText}>Valor</Text></View>
          </View>

          {despesas.map((d, i) => (
            <View key={d.id} style={styles.tableRow}>
              <TextInput
                style={[styles.cellInput, { width: '15%' }]}
                value={d.data}
                onChangeText={(t) => atualizarDespesa(d.id, 'data', t)}
                placeholder="00/00"
              />
              <TextInput
                style={[styles.cellInput, { width: '50%' }]}
                value={d.descricao}
                onChangeText={(t) => atualizarDespesa(d.id, 'descricao', t)}
                placeholder="..."
              />
              <TextInput
                style={[styles.cellInput, { width: '25%', textAlign: 'right' }]}
                value={d.valor}
                onChangeText={(t) => atualizarDespesa(d.id, 'valor', t)}
                placeholder="0,00"
                keyboardType="numeric"
              />
              <TouchableOpacity
                style={[styles.cellBtnRemove, { width: '10%' }]}
                onPress={() => removerLinha(d.id)}
              >
                <Ionicons name="trash-outline" size={16} color="#ff4444" />
              </TouchableOpacity>
            </View>
          ))}

          <View style={[styles.tableTotalRow, { borderBottomWidth: 0 }]}>
            <View style={[styles.cell, { width: '65%' }]}><Text style={styles.totalLabelCell}>TOTAL</Text></View>
            <View style={[styles.cell, { width: '25%', borderRightWidth: 1, borderRightColor: '#000' }]}><Text style={styles.totalValueCell}>R$ {total}</Text></View>
            <View style={{ width: '10%' }} />
          </View>
        </View>

        <View style={styles.tableActions}>
          <TouchableOpacity style={styles.btnAddRow} onPress={adicionarLinha}>
            <Ionicons name="add-circle" size={20} color="#fff" />
            <Text style={styles.btnAddRowText}>Nova Despesa</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.btnClear} onPress={limparFormulario}>
            <Ionicons name="trash" size={20} color="#fff" />
            <Text style={styles.btnClearText}>Limpar Tudo</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.obsText}>Obs: Para cálculo de combustível, tem-se que o reembolso será R$ 1,30 p/km.</Text>

        {/* Termos Legais */}
        <View style={styles.legalSection}>
          <Text style={styles.legalHeader}>Ainda, declaro estar ciente dos critérios abaixo:</Text>
          <Text style={styles.legalText}><Text style={{ fontWeight: 'bold' }}>1. Custos com viagens:</Text> a. Autorizados pelo líder; b. Incluem combustível, pedágio e Uber.</Text>
          <Text style={styles.legalText}><Text style={{ fontWeight: 'bold' }}>2. Materiais de Campo:</Text> Compras urgentes para pesquisa.</Text>
        </View>

        <Text style={styles.anexoPrompt}>COMPROVANTES</Text>

        {/* Área de Fotos */}
        <View style={styles.photoSection}>
          <TouchableOpacity style={styles.photoBtn} onPress={selecionarFotos}>
            <Ionicons name="images" size={24} color={BRAND.blue} />
            <Text style={styles.photoBtnText}>Anexar Comprovantes ({fotos.length})</Text>
          </TouchableOpacity>

          <ScrollView horizontal style={styles.photoList}>
            {fotos.map((f, i) => (
              <View key={i} style={styles.photoThumb}>
                <Image source={{ uri: f.uri }} style={styles.thumbImg} />
                <TouchableOpacity style={styles.photoRemove} onPress={() => removerFoto(f.uri)}>
                  <Ionicons name="close-circle" size={20} color="#ff4444" />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* Rodapé e Botão */}
        <View style={styles.footerSpacing} />

        <View style={styles.signatureSection}>
          <View style={styles.signaturePlaceholder}>
            {signature ? (
              <View style={styles.signatureImageContainer}>
                <Image source={{ uri: signature }} style={styles.signatureImage} resizeMode="contain" />
                <TouchableOpacity style={styles.btnChangeSignature} onPress={() => setSignature(null)}>
                  <Ionicons name="refresh-circle" size={20} color={BRAND.red} />
                  <Text style={styles.btnChangeSignatureText}>Trocar Assinatura</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity onPress={() => setShowSigModal(true)} style={styles.btnSignature}>
                <Ionicons name="pencil-outline" size={24} color="#9ca3af" style={{ marginBottom: 8 }} />
                <Text style={styles.btnSignatureText}>Toque aqui para assinar</Text>
              </TouchableOpacity>
            )}
          </View>
          <View style={styles.signatureLine} />
          <Text style={styles.signatureLabel}>ASSINATURA DO SOLICITANTE</Text>
          <Text style={styles.signatureLabel}>Carlos Roberto Cornélio</Text>
        </View>


        <View style={styles.institutionFooter}>
          <Text style={styles.footerInfo}>AVANÇAR - Associação de Estudos em Políticas Sociais</Text>
        </View>

        <TouchableOpacity
          style={[styles.btnAction, loading && { opacity: 0.7 }]}
          onPress={() => gerarPDF()}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.btnActionText}>GERAR E ENVIAR FORMULÁRIO</Text>
          )}
        </TouchableOpacity>
      </ScrollView>

      {/* Modal moved outside ScrollView */}
      <Modal visible={showSigModal} animationType="slide" transparent={false}>
        <View style={{ flex: 1, backgroundColor: '#fff', paddingTop: Platform.OS === 'ios' ? 50 : 0 }}>
          <View style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingHorizontal: 20,
            paddingVertical: 15,
            backgroundColor: '#f8f8f8',
            borderBottomWidth: 1,
            borderBottomColor: '#ddd'
          }}>
            <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#333' }}>Assinatura Digital</Text>
            <TouchableOpacity onPress={() => setShowSigModal(false)}>
              <Ionicons name="close-circle" size={32} color="#f44336" />
            </TouchableOpacity>
          </View>

          <View style={{ flex: 1, paddingBottom: 10 }}>
            <SignatureScreen
              onOK={handleSignature}
              onEmpty={() => console.log('Empty')}
              descriptionText="Assine acima"
              clearText="Limpar"
              confirmText="Salvar"
              webStyle={`
                  .m-signature-pad {
                    box-shadow: none;
                    border: none;
                    margin: 0;
                    height: 100%;
                  }
                  .m-signature-pad--body {
                    border: 1px solid #ccc; /* Darker border */
                    bottom: 70px;
                  }
                  .m-signature-pad--footer {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    padding: 0 20px;
                    background-color: #f8f8f8;
                    height: 70px;
                    position: absolute;
                    bottom: 0px;
                    left: 0px;
                    right: 0px;
                    border-top: 1px solid #ddd;
                  }
                  .button {
                    background-color: #2e7d32;
                    color: #FFF;
                    padding: 10px 25px;
                    border-radius: 6px;
                    font-weight: bold;
                    font-size: 16px;
                  }
                  .button.clear {
                    background-color: #757575;
                  }
                `}
            />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const BRAND = {
  blue: '#1e40af',   // Blue from logo
  red: '#be123c',    // Red from logo
  green: '#15803d',  // Green from logo
  orange: '#ca8a04', // Orange/Yellow from logo
  black: '#111827',  // Deep dark
  gray: '#f3f4f6',   // Light background
  white: '#ffffff',
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BRAND.gray },
  paper: {
    flex: 1,
    backgroundColor: BRAND.white,
    margin: 12,
    borderRadius: 12,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    overflow: 'hidden'
  },
  paperContent: { padding: 20 },

  formHeader: {
    backgroundColor: BRAND.white,
    padding: 20,
    alignItems: 'center',
  },
  brand: { fontSize: 34, fontWeight: 'bold', color: '#666', letterSpacing: 2 },
  subBrand: { fontSize: 11, color: '#333', textAlign: 'center', marginTop: 2, fontWeight: '500' },
  headerLine: { width: '100%', height: 6, backgroundColor: BRAND.black, marginTop: 15 },

  dateContainer: { alignItems: 'flex-end', marginBottom: 20, marginTop: 15 },
  dateText: { fontSize: 13, color: '#666', fontWeight: 'bold' },

  formTitle: { fontSize: 18, fontWeight: 'bold', color: BRAND.black, marginBottom: 4 },
  formSubtitle: { fontSize: 13, fontWeight: 'bold', color: BRAND.black, marginBottom: 20 },

  refSection: {
    marginBottom: 20,
    padding: 15,
    backgroundColor: BRAND.gray,
    borderRadius: 10
  },
  textRegular: { fontSize: 13, color: '#333', marginBottom: 8, lineHeight: 20 },

  fieldRowFixed: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  fieldLabel: { fontSize: 13, fontWeight: 'bold', color: BRAND.black, width: 100 },
  fieldInput: {
    flex: 1,
    borderBottomWidth: 2,
    borderBottomColor: BRAND.blue,
    paddingVertical: 8,
    fontSize: 14,
    color: BRAND.blue,
    fontWeight: 'bold'
  },

  table: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginTop: 15,
    borderRadius: 8,
    overflow: 'hidden'
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: BRAND.gray,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb'
  },
  cell: { borderRightWidth: 1, borderRightColor: '#e5e7eb', padding: 10, justifyContent: 'center' },
  cellHeaderText: { fontSize: 12, fontWeight: 'bold', textAlign: 'center', color: BRAND.black },

  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    alignItems: 'center',
    backgroundColor: '#fff'
  },
  cellInput: { borderRightWidth: 1, borderRightColor: '#e5e7eb', padding: 10, fontSize: 13, color: BRAND.black, minHeight: 45 },
  cellBtnRemove: { alignItems: 'center', justifyContent: 'center', padding: 10 },

  tableTotalRow: {
    flexDirection: 'row',
    backgroundColor: BRAND.white,
    borderTopWidth: 2,
    borderTopColor: BRAND.blue,
    paddingVertical: 10
  },
  totalLabelCell: { fontSize: 15, fontWeight: 'bold', textAlign: 'center', color: BRAND.black },
  totalValueCell: { fontSize: 15, fontWeight: 'bold', textAlign: 'right', color: BRAND.blue },

  tableActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 15 },
  btnAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: BRAND.green,
    borderRadius: 8
  },
  btnAddRowText: { marginLeft: 8, color: '#fff', fontSize: 13, fontWeight: 'bold' },
  btnClear: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: BRAND.red,
    borderRadius: 8
  },
  btnClearText: { marginLeft: 8, color: '#fff', fontSize: 13, fontWeight: 'bold' },

  obsText: { fontSize: 11, fontStyle: 'italic', marginTop: 15, color: '#6b7280' },

  legalSection: {
    marginTop: 20,
    padding: 15,
    backgroundColor: '#fffef0',
    borderLeftWidth: 4,
    borderLeftColor: BRAND.orange,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fef3c7'
  },
  legalHeader: { fontSize: 12, fontWeight: 'bold', color: BRAND.orange, marginBottom: 8 },
  legalText: { fontSize: 11, color: '#555', marginBottom: 5, lineHeight: 16 },

  anexoPrompt: { textAlign: 'center', fontWeight: 'bold', marginTop: 25, marginBottom: 15, fontSize: 14, color: BRAND.black },
  photoSection: { marginBottom: 25 },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderStyle: 'dashed',
    borderWidth: 2,
    borderColor: BRAND.blue,
    borderRadius: 12,
    backgroundColor: '#eff6ff'
  },
  photoBtnText: { marginLeft: 10, color: BRAND.blue, fontSize: 14, fontWeight: 'bold' },
  photoList: { marginTop: 15 },
  photoThumb: { marginRight: 12, position: 'relative' },
  thumbImg: { width: 90, height: 90, borderRadius: 10 },
  photoRemove: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: BRAND.red,
    borderRadius: 12,
    padding: 2,
    elevation: 3
  },

  footerSpacing: { height: 40 },
  signatureSection: { width: '90%', alignSelf: 'center', alignItems: 'center', marginTop: 40, marginBottom: 30 },
  signaturePlaceholder: {
    height: 120,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    marginBottom: 10,
    backgroundColor: BRAND.gray,
    borderRadius: 12
  },
  signatureImageContainer: { alignItems: 'center' },
  signatureImage: { width: 220, height: 90 },
  btnChangeSignature: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    padding: 8,
    backgroundColor: '#fee2e2',
    borderRadius: 6
  },
  btnChangeSignatureText: { marginLeft: 5, color: BRAND.red, fontSize: 12, fontWeight: 'bold' },
  signatureLine: { width: '90%', height: 2, backgroundColor: BRAND.black },
  signatureLabel: { fontSize: 12, fontWeight: 'bold', textAlign: 'center', paddingTop: 8, color: BRAND.black },
  btnSignature: {
    padding: 20,
    borderStyle: 'dashed',
    borderWidth: 2,
    borderColor: '#9ca3af',
    borderRadius: 12,
    alignItems: 'center',
    width: '90%'
  },
  btnSignatureText: { color: '#4b5563', fontSize: 14, fontWeight: 'bold' },

  institutionFooter: { marginTop: 30, paddingBottom: 20, alignItems: 'center' },
  footerInfo: { fontSize: 10, color: '#9ca3af', fontWeight: '600', letterSpacing: 1 },

  btnAction: {
    backgroundColor: BRAND.blue,
    padding: 20,
    borderRadius: 12,
    marginTop: 10,
    alignItems: 'center',
    elevation: 4,
    shadowColor: BRAND.blue,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10
  },
  btnActionText: { color: '#fff', fontWeight: 'bold', fontSize: 16, letterSpacing: 1.5 },
});
