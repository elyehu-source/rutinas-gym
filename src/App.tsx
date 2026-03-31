import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenAI, Type } from '@google/genai';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';
import * as XLSX from 'xlsx';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { 
  Dumbbell, Activity, Scale, Ruler, Utensils, User, Target, Calendar, 
  Loader2, FolderOpen, Save, Trash2, Download, Battery, 
  Moon, Sun, Printer, Clock, AlertTriangle, History, X, ChevronRight,
  CheckCircle2, Circle, FileSpreadsheet
} from 'lucide-react';

interface RoutineTemplate {
  id: string;
  name: string;
  profile: {
    peso: number | '';
    talla: number | '';
    nivel: string;
    tipoCuerpo: string;
    alimentacion: string;
    objetivo: string;
    dias: number | '';
    equipamiento: string;
    tiempo: string;
    lesiones: string;
  };
}

interface Ejercicio {
  nombre: string;
  series: string;
  repeticiones: string;
  descanso: string;
  notas: string;
}

interface DiaEntrenamiento {
  dia: string;
  descripcion: string;
  ejercicios: Ejercicio[];
}

interface Macros {
  calorias: number;
  proteina: number;
  carbohidratos: number;
  grasas: number;
}

interface Comida {
  tipo: string;
  platillo: string;
  detalles: string;
}

interface DiaDieta {
  dia: string;
  comidas: Comida[];
}

interface SemanaDieta {
  semana: string;
  enfoque: string;
  dias: DiaDieta[];
}

interface RoutineData {
  pesoIdeal: string;
  analisis: string;
  macros: Macros;
  nutricion: string;
  dietaMensual: SemanaDieta[];
  entrenamiento: DiaEntrenamiento[];
  recuperacion: string;
}

interface SavedRoutine {
  id: string;
  date: string;
  profile: RoutineTemplate['profile'];
  data: RoutineData;
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export default function App() {
  // Theme State
  const [darkMode, setDarkMode] = useState(false);

  // Profile State
  const [peso, setPeso] = useState<number | ''>('');
  const [talla, setTalla] = useState<number | ''>('');
  const [nivel, setNivel] = useState('Principiante');
  const [tipoCuerpo, setTipoCuerpo] = useState('Ectomorfo');
  const [alimentacion, setAlimentacion] = useState('Omnívora');
  const [objetivo, setObjetivo] = useState('Ganar masa muscular');
  const [dias, setDias] = useState<number | ''>(3);
  const [equipamiento, setEquipamiento] = useState('Gimnasio completo');
  const [tiempo, setTiempo] = useState('60 min');
  const [lesiones, setLesiones] = useState('');
  const [imc, setImc] = useState<number | null>(null);
  
  // App State
  const [loading, setLoading] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [routineData, setRoutineData] = useState<RoutineData | null>(null);
  const [activeTab, setActiveTab] = useState<'analisis' | 'nutricion' | 'entrenamiento' | 'recuperacion'>('entrenamiento');
  const [error, setError] = useState<string | null>(null);
  const [completedExercises, setCompletedExercises] = useState<Record<string, boolean>>({});
  const printRef = useRef<HTMLDivElement>(null);

  // Templates & History State
  const [templates, setTemplates] = useState<RoutineTemplate[]>([]);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [history, setHistory] = useState<SavedRoutine[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  // Initialization
  useEffect(() => {
    const savedTemplates = localStorage.getItem('routine_templates');
    if (savedTemplates) {
      try { setTemplates(JSON.parse(savedTemplates)); } catch (e) { console.error(e); }
    }
    const savedHistory = localStorage.getItem('routine_history');
    if (savedHistory) {
      try { setHistory(JSON.parse(savedHistory)); } catch (e) { console.error(e); }
    }
    const savedTheme = localStorage.getItem('darkMode');
    if (savedTheme) {
      setDarkMode(JSON.parse(savedTheme));
    } else {
      setDarkMode(window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
  }, []);

  // Theme Effect
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('darkMode', JSON.stringify(darkMode));
  }, [darkMode]);

  // Save to LocalStorage
  useEffect(() => {
    localStorage.setItem('routine_templates', JSON.stringify(templates));
  }, [templates]);

  useEffect(() => {
    localStorage.setItem('routine_history', JSON.stringify(history));
  }, [history]);

  // IMC Calculation
  useEffect(() => {
    if (peso && talla) {
      const heightInMeters = Number(talla) / 100;
      const calculatedImc = Number(peso) / (heightInMeters * heightInMeters);
      setImc(parseFloat(calculatedImc.toFixed(1)));
    } else {
      setImc(null);
    }
  }, [peso, talla]);

  // Template Handlers
  const handleSaveTemplate = () => {
    if (!newTemplateName.trim()) return;
    const newTemplate: RoutineTemplate = {
      id: Date.now().toString(),
      name: newTemplateName,
      profile: { peso, talla, nivel, tipoCuerpo, alimentacion, objetivo, dias, equipamiento, tiempo, lesiones }
    };
    setTemplates([...templates, newTemplate]);
    setNewTemplateName('');
    setIsSavingTemplate(false);
  };

  const handleLoadTemplate = (template: RoutineTemplate) => {
    setPeso(template.profile.peso);
    setTalla(template.profile.talla);
    setNivel(template.profile.nivel);
    setTipoCuerpo(template.profile.tipoCuerpo);
    setAlimentacion(template.profile.alimentacion);
    setObjetivo(template.profile.objetivo);
    setDias(template.profile.dias);
    setEquipamiento(template.profile.equipamiento || 'Gimnasio completo');
    setTiempo(template.profile.tiempo || '60 min');
    setLesiones(template.profile.lesiones || '');
  };

  const handleDeleteTemplate = (id: string) => {
    setTemplates(templates.filter(t => t.id !== id));
  };

  // History Handlers
  const toggleExercise = (diaIdx: number, ejIdx: number) => {
    const key = `${diaIdx}-${ejIdx}`;
    setCompletedExercises(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const saveToHistory = (data: RoutineData) => {
    const newItem: SavedRoutine = {
      id: Date.now().toString(),
      date: new Date().toLocaleDateString(),
      profile: { peso, talla, nivel, tipoCuerpo, alimentacion, objetivo, dias, equipamiento, tiempo, lesiones },
      data
    };
    setHistory(prev => [newItem, ...prev].slice(0, 15)); // Keep last 15
  };

  const loadFromHistory = (item: SavedRoutine) => {
    setPeso(item.profile.peso);
    setTalla(item.profile.talla);
    setNivel(item.profile.nivel);
    setTipoCuerpo(item.profile.tipoCuerpo);
    setAlimentacion(item.profile.alimentacion);
    setObjetivo(item.profile.objetivo);
    setDias(item.profile.dias);
    setEquipamiento(item.profile.equipamiento || 'Gimnasio completo');
    setTiempo(item.profile.tiempo || '60 min');
    setLesiones(item.profile.lesiones || '');
    setRoutineData(item.data);
    setActiveTab('entrenamiento');
    setShowHistory(false);
    setCompletedExercises({});
  };

  const deleteFromHistory = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setHistory(history.filter(h => h.id !== id));
  };

  // Generation
  const generateRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!peso || !talla || !dias) {
      setError('Por favor, completa todos los campos numéricos.');
      return;
    }

    setLoading(true);
    setError(null);
    setRoutineData(null);

    const prompt = `
      Actúa como un preparador físico profesional y nutricionista experto.
      Crea un plan integral de entrenamiento y alimentación para un cliente con el siguiente perfil:
      
      - Nivel de experiencia: ${nivel}
      - Peso actual: ${peso} kg
      - Talla: ${talla} cm
      - Índice de Masa Corporal (IMC): ${imc}
      - Tipo de cuerpo: ${tipoCuerpo}
      - Preferencia de alimentación: ${alimentacion}
      - Objetivo principal: ${objetivo}
      - Días de entrenamiento a la semana: ${dias}
      - Equipamiento disponible: ${equipamiento}
      - Tiempo por sesión: ${tiempo}
      ${lesiones ? `- Lesiones o limitaciones físicas: ${lesiones}` : ''}

      REQUISITOS DE NUTRICIÓN (MUY IMPORTANTE):
      1. Calcula y proporciona el "Peso Ideal" o rango de peso saludable.
      2. Diseña un PLAN DE ALIMENTACIÓN MENSUAL estructurado en 4 semanas. ES OBLIGATORIO QUE CADA SEMANA INCLUYA LOS 7 DÍAS COMPLETOS (Lunes, Martes, Miércoles, Jueves, Viernes, Sábado y Domingo) con todas sus comidas. No omitas ningún día.
      3. BASA LA DIETA ESTRICTAMENTE EN LA GASTRONOMÍA DEL ESTADO DE SONORA, MÉXICO. Utiliza ingredientes y platillos típicos (ej. carne asada, tortillas de harina, frijoles, chiltepín, machaca, coyotas adaptadas, aguacate, etc.) pero adaptados de forma saludable para cumplir el objetivo del cliente y respetando su preferencia de alimentación (${alimentacion}).
      
      REQUISITOS ADICIONALES:
      4. En la sección de RECUPERACIÓN, incluye obligatoriamente una RUTINA DE ESTIRAMIENTO detallada (ejercicios, duración, series) adecuada para el plan.
    `;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              pesoIdeal: { type: Type.STRING, description: "Rango de peso ideal estimado en kg (ej. '70 - 75 kg')" },
              analisis: { type: Type.STRING, description: "Análisis del perfil, IMC, tipo de cuerpo y adaptaciones por lesiones en formato markdown" },
              macros: {
                type: Type.OBJECT,
                description: "Cálculo estimado de calorías y macronutrientes diarios recomendados",
                properties: {
                  calorias: { type: Type.NUMBER, description: "Calorías totales diarias" },
                  proteina: { type: Type.NUMBER, description: "Gramos de proteína diarios" },
                  carbohidratos: { type: Type.NUMBER, description: "Gramos de carbohidratos diarios" },
                  grasas: { type: Type.NUMBER, description: "Gramos de grasas diarios" }
                },
                required: ["calorias", "proteina", "carbohidratos", "grasas"]
              },
              nutricion: { type: Type.STRING, description: "Recomendaciones de alimentación y ejemplos de comidas en formato markdown" },
              dietaMensual: {
                type: Type.ARRAY,
                description: "Plan de alimentación mensual estructurado en semanas y días",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    semana: { type: Type.STRING, description: "Ej: Semana 1" },
                    enfoque: { type: Type.STRING, description: "Enfoque de la semana" },
                    dias: {
                      type: Type.ARRAY,
                      description: "Lista de los 7 días de la semana (Lunes a Domingo)",
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          dia: { type: Type.STRING, description: "Día de la semana (Lunes, Martes, Miércoles, Jueves, Viernes, Sábado, Domingo)" },
                          comidas: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                tipo: { type: Type.STRING, description: "Ej: Desayuno, Comida, Cena, Snack" },
                                platillo: { type: Type.STRING, description: "Nombre del platillo estilo Sonora" },
                                detalles: { type: Type.STRING, description: "Ingredientes y porciones" }
                              },
                              required: ["tipo", "platillo", "detalles"]
                            }
                          }
                        },
                        required: ["dia", "comidas"]
                      }
                    }
                  },
                  required: ["semana", "enfoque", "dias"]
                }
              },
              entrenamiento: {
                type: Type.ARRAY,
                description: `Lista de exactamente ${dias} días de entrenamiento adaptados al tiempo de ${tiempo} y equipamiento: ${equipamiento}`,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    dia: { type: Type.STRING, description: "Ej: Día 1 - Pecho y Tríceps" },
                    descripcion: { type: Type.STRING, description: "Enfoque del día" },
                    ejercicios: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          nombre: { type: Type.STRING },
                          series: { type: Type.STRING },
                          repeticiones: { type: Type.STRING },
                          descanso: { type: Type.STRING },
                          notas: { type: Type.STRING }
                        },
                        required: ["nombre", "series", "repeticiones", "descanso", "notas"]
                      }
                    }
                  },
                  required: ["dia", "descripcion", "ejercicios"]
                }
              },
              recuperacion: { type: Type.STRING, description: "Consejos de recuperación en formato markdown" }
            },
            required: ["pesoIdeal", "analisis", "macros", "nutricion", "dietaMensual", "entrenamiento", "recuperacion"]
          }
        }
      });
      
      if (response.text) {
        const data = JSON.parse(response.text) as RoutineData;
        setRoutineData(data);
        saveToHistory(data);
        setActiveTab('entrenamiento');
        setCompletedExercises({});
      }
    } catch (err: any) {
      console.error(err);
      if (err?.message?.includes('429') || err?.message?.includes('quota') || err?.message?.includes('RESOURCE_EXHAUSTED')) {
        setError('Has excedido tu cuota actual de la API de Gemini. Por favor, revisa tus detalles de facturación o intenta más tarde.');
      } else {
        setError('Hubo un error al generar la rutina. Por favor, intenta de nuevo.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Export & Print
  const handleDownloadExcel = () => {
    if (!routineData) return;

    const wb = XLSX.utils.book_new();

    // 1. Resumen / Macros
    const resumenData = [
      ["Plan de Entrenamiento Personalizado"],
      ["Objetivo", objetivo],
      ["Nivel", nivel],
      ["Peso Ideal", routineData.pesoIdeal],
      [],
      ["Macros Diarios"],
      ["Calorías", routineData.macros.calorias],
      ["Proteína (g)", routineData.macros.proteina],
      ["Carbohidratos (g)", routineData.macros.carbohidratos],
      ["Grasas (g)", routineData.macros.grasas],
    ];
    const wsResumen = XLSX.utils.aoa_to_sheet(resumenData);
    XLSX.utils.book_append_sheet(wb, wsResumen, "Resumen");

    // 2. Entrenamiento
    const entrenamientoData = [
      ["Día", "Descripción", "Ejercicio", "Series", "Repeticiones", "Descanso", "Notas"]
    ];
    routineData.entrenamiento.forEach(dia => {
      dia.ejercicios.forEach(ej => {
        entrenamientoData.push([dia.dia, dia.descripcion, ej.nombre, ej.series, ej.repeticiones, ej.descanso, ej.notas]);
      });
    });
    const wsEntrenamiento = XLSX.utils.aoa_to_sheet(entrenamientoData);
    XLSX.utils.book_append_sheet(wb, wsEntrenamiento, "Entrenamiento");

    // 3. Dieta Mensual
    if (routineData.dietaMensual && routineData.dietaMensual.length > 0) {
      const dietaData = [
        ["Semana", "Enfoque", "Día", "Comida", "Platillo", "Detalles"]
      ];
      routineData.dietaMensual.forEach(semana => {
        semana.dias.forEach(dia => {
          dia.comidas.forEach(comida => {
            dietaData.push([semana.semana, semana.enfoque, dia.dia, comida.tipo, comida.platillo, comida.detalles]);
          });
        });
      });
      const wsDieta = XLSX.utils.aoa_to_sheet(dietaData);
      XLSX.utils.book_append_sheet(wb, wsDieta, "Dieta Mensual");
    }

    // 4. Análisis
    const analisisData = [
      ["Análisis"],
      [routineData.analisis]
    ];
    const wsAnalisis = XLSX.utils.aoa_to_sheet(analisisData);
    XLSX.utils.book_append_sheet(wb, wsAnalisis, "Análisis");

    // 5. Nutrición
    const nutricionData = [
      ["Nutrición"],
      [routineData.nutricion]
    ];
    const wsNutricion = XLSX.utils.aoa_to_sheet(nutricionData);
    XLSX.utils.book_append_sheet(wb, wsNutricion, "Nutrición");

    // 6. Recuperación
    const recuperacionData = [
      ["Recuperación"],
      [routineData.recuperacion]
    ];
    const wsRecuperacion = XLSX.utils.aoa_to_sheet(recuperacionData);
    XLSX.utils.book_append_sheet(wb, wsRecuperacion, "Recuperación");

    // Save
    XLSX.writeFile(wb, `Rutina_${objetivo.replace(/\s+/g, '_')}.xlsx`);
  };

  const handlePrint = async () => {
    if (!printRef.current || !routineData) return;
    setIsGeneratingPdf(true);
    
    // Check if dark mode is active and temporarily disable it
    const isDarkMode = document.documentElement.classList.contains('dark');
    if (isDarkMode) {
      document.documentElement.classList.remove('dark');
    }
    
    try {
      const element = printRef.current;
      
      // Temporarily make it visible but off-screen
      element.classList.remove('hidden');
      element.style.position = 'absolute';
      element.style.left = '0';
      element.style.top = '0';
      element.style.width = '800px';
      element.style.zIndex = '-9999';
      element.style.backgroundColor = 'white';
      element.style.color = 'black';

      // Wait for the browser to apply styles and render
      await new Promise(resolve => setTimeout(resolve, 300));

      // html-to-image handles oklch colors because it uses the browser's native SVG rendering
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      
      const sections = Array.from(element.children[0].children) as HTMLElement[];
      let isFirstPage = true;

      for (const section of sections) {
        const dataUrl = await toPng(section, {
          quality: 0.95,
          pixelRatio: 1.5,
          backgroundColor: '#ffffff'
        });

        const imgProps = pdf.getImageProperties(dataUrl);
        const margin = 15; // 15mm margin
        const imgWidth = pdfWidth - (margin * 2);
        const imgHeight = (imgProps.height * imgWidth) / imgProps.width;

        let heightLeft = imgHeight;
        let position = margin; // Start at top margin

        if (!isFirstPage) {
          pdf.addPage();
        }

        pdf.addImage(dataUrl, 'PNG', margin, position, imgWidth, imgHeight);
        heightLeft -= (pdfHeight - margin * 2); // Available height on first page of this section

        while (heightLeft > 0) {
          position = position - (pdfHeight - margin * 2); // Shift up by the available page height
          pdf.addPage();
          // We want the next part of the image to start at the top margin
          // The image is shifted up by `position` (which is negative)
          pdf.addImage(dataUrl, 'PNG', margin, position, imgWidth, imgHeight);
          heightLeft -= (pdfHeight - margin * 2);
        }

        isFirstPage = false;
      }

      pdf.save(`Rutina_${objetivo.replace(/\s+/g, '_')}.pdf`);
      
      setShowPdfPreview(false);
    } catch (error) {
      console.error("Error generating PDF:", error);
    } finally {
      if (printRef.current) {
        const element = printRef.current;
        element.classList.add('hidden');
        element.style.position = '';
        element.style.left = '';
        element.style.top = '';
        element.style.width = '';
        element.style.zIndex = '';
        element.style.backgroundColor = '';
        element.style.color = '';
      }
      if (isDarkMode) {
        document.documentElement.classList.add('dark');
      }
      setIsGeneratingPdf(false);
    }
  };

  const PrintContent = () => {
    if (!routineData) return null;
    return (
      <div className="p-8 space-y-12">
        <div>
          <div className="text-center border-b-2 border-slate-200 pb-6 mb-12">
            <h1 className="text-3xl font-bold mb-2">Plan de Entrenamiento Personalizado</h1>
            <p className="text-slate-500">Generado para objetivo: {objetivo}</p>
          </div>

          <section>
            <h2 className="text-2xl font-bold mb-4 border-b border-slate-200 pb-2">Perfil del Cliente</h2>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div><strong>Nivel:</strong> {nivel}</div>
              <div><strong>Peso:</strong> {peso} kg</div>
              <div><strong>Talla:</strong> {talla} cm</div>
              <div><strong>IMC:</strong> {imc}</div>
              <div><strong>Peso Ideal:</strong> {routineData.pesoIdeal}</div>
              <div><strong>Tipo de cuerpo:</strong> {tipoCuerpo}</div>
              <div><strong>Alimentación:</strong> {alimentacion}</div>
              <div><strong>Equipamiento:</strong> {equipamiento}</div>
              <div><strong>Tiempo/sesión:</strong> {tiempo}</div>
              {lesiones && <div className="col-span-2 text-red-600"><strong>Lesiones:</strong> {lesiones}</div>}
            </div>
          </section>
        </div>

        <section>
          <h2 className="text-2xl font-bold mb-4 border-b border-slate-200 pb-2">Análisis</h2>
          <div className="prose max-w-none"><ReactMarkdown>{routineData.analisis}</ReactMarkdown></div>
        </section>

        <section>
          <h2 className="text-2xl font-bold mb-4 border-b border-slate-200 pb-2">Nutrición y Macros</h2>
          <div className="flex gap-8 mb-6">
            <div><strong>Calorías:</strong> {routineData.macros.calorias} kcal</div>
            <div><strong>Proteína:</strong> {routineData.macros.proteina} g</div>
            <div><strong>Carbohidratos:</strong> {routineData.macros.carbohidratos} g</div>
            <div><strong>Grasas:</strong> {routineData.macros.grasas} g</div>
          </div>
          <div className="prose max-w-none mb-6"><ReactMarkdown>{routineData.nutricion}</ReactMarkdown></div>
        </section>

        {routineData.dietaMensual && routineData.dietaMensual.length > 0 && (
          <>
            <section>
              <h3 className="text-2xl font-bold border-b border-slate-200 pb-2 mb-6">Plan de Alimentación Mensual</h3>
            </section>
            {routineData.dietaMensual.map((semana, sIdx) => (
              <section key={sIdx} className="break-inside-avoid mb-6">
                <h4 className="text-xl font-bold">{semana.semana}</h4>
                <p className="text-sm italic text-slate-600 mb-3">{semana.enfoque}</p>
                <div className="space-y-4">
                  {semana.dias.map((dia, dIdx) => (
                    <div key={dIdx} className="border-l-2 border-slate-300 pl-3">
                      <h5 className="font-bold text-sm mb-2">{dia.dia}</h5>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        {dia.comidas.map((comida, cIdx) => (
                          <div key={cIdx} className="bg-slate-50 p-2 rounded border border-slate-200">
                            <strong className="block text-xs uppercase">{comida.tipo}</strong>
                            <span className="font-medium">{comida.platillo}</span>
                            <p className="text-xs text-slate-600 mt-1">{comida.detalles}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </>
        )}

        <section>
          <h2 className="text-2xl font-bold mb-4 border-b border-slate-200 pb-2">Rutina de Entrenamiento</h2>
          <div className="space-y-8">
            {routineData.entrenamiento.map((dia, idx) => (
              <div key={idx} className="break-inside-avoid">
                <h3 className="text-xl font-bold">{dia.dia}</h3>
                <p className="text-slate-600 italic mb-3">{dia.descripcion}</p>
                <table className="w-full text-left text-sm border-collapse border border-slate-300">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="border border-slate-300 px-3 py-2">Ejercicio</th>
                      <th className="border border-slate-300 px-3 py-2">Series</th>
                      <th className="border border-slate-300 px-3 py-2">Reps</th>
                      <th className="border border-slate-300 px-3 py-2">Descanso</th>
                      <th className="border border-slate-300 px-3 py-2">Notas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dia.ejercicios.map((ej, eIdx) => (
                      <tr key={eIdx}>
                        <td className="border border-slate-300 px-3 py-2 font-medium">{ej.nombre}</td>
                        <td className="border border-slate-300 px-3 py-2">{ej.series}</td>
                        <td className="border border-slate-300 px-3 py-2">{ej.repeticiones}</td>
                        <td className="border border-slate-300 px-3 py-2">{ej.descanso}</td>
                        <td className="border border-slate-300 px-3 py-2">{ej.notas}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </section>

        <section className="break-inside-avoid">
          <h2 className="text-2xl font-bold mb-4 border-b border-slate-200 pb-2">Recuperación</h2>
          <div className="prose max-w-none"><ReactMarkdown>{routineData.recuperacion}</ReactMarkdown></div>
        </section>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-sans transition-colors duration-200">
      
      {/* Header */}
      <header className="bg-indigo-600 dark:bg-indigo-800 text-white py-4 sm:py-6 shadow-md sticky top-0 z-20 print:hidden">
        <div className="container mx-auto px-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Dumbbell className="w-6 h-6 sm:w-8 sm:h-8" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Generador de Rutinas Pro</h1>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <button 
              onClick={() => setShowHistory(true)}
              className="p-2 hover:bg-white/10 rounded-full transition-colors flex items-center gap-2"
              title="Historial de Rutinas"
            >
              <History className="w-5 h-5" />
              <span className="hidden sm:inline text-sm font-medium">Historial</span>
            </button>
            <button 
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 hover:bg-white/10 rounded-full transition-colors"
              title="Alternar tema oscuro"
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* PDF Preview Modal */}
      {showPdfPreview && routineData && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <Printer className="w-5 h-5 text-indigo-500" /> Previsualización del PDF
              </h2>
              <button onClick={() => setShowPdfPreview(false)} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-100 dark:bg-slate-900">
              <div className="bg-white text-black max-w-[800px] mx-auto shadow-md border border-slate-200">
                <PrintContent />
              </div>
            </div>

            <div className="p-4 sm:p-6 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-3">
              <button 
                onClick={() => setShowPdfPreview(false)}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium rounded-lg hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors"
              >
                Cancelar
              </button>
              <button 
                onClick={() => {
                  handlePrint();
                }}
                disabled={isGeneratingPdf}
                className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                {isGeneratingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                {isGeneratingPdf ? 'Generando...' : 'Confirmar y Descargar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* History Modal */}
      {showHistory && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 print:hidden">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between bg-slate-50 dark:bg-slate-800/50">
              <h2 className="text-xl font-bold flex items-center gap-2">
                <History className="w-5 h-5 text-indigo-500" /> Historial de Rutinas
              </h2>
              <button onClick={() => setShowHistory(false)} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 sm:p-6 overflow-y-auto flex-1">
              {history.length === 0 ? (
                <div className="text-center text-slate-500 dark:text-slate-400 py-8">
                  No hay rutinas en el historial aún.
                </div>
              ) : (
                <div className="space-y-3">
                  {history.map((item) => (
                    <div 
                      key={item.id} 
                      onClick={() => loadFromHistory(item)}
                      className="group p-4 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-indigo-500 dark:hover:border-indigo-500 hover:shadow-md transition-all cursor-pointer bg-white dark:bg-slate-800 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          {item.profile.objetivo} <span className="text-xs font-normal px-2 py-0.5 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-full">{item.date}</span>
                        </div>
                        <div className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                          {item.profile.nivel} • {item.profile.dias} días • {item.profile.equipamiento}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={(e) => deleteFromHistory(item.id, e)}
                          className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-full transition-colors opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-indigo-500" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <main className="container mx-auto px-4 py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
          
          {/* Formulario */}
          <div className="lg:col-span-4 space-y-6 lg:sticky lg:top-24 self-start print:hidden">
            
            {/* Plantillas */}
            <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 transition-colors">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <FolderOpen className="w-5 h-5 text-indigo-500" />
                  Plantillas Rápidas
                </h2>
              </div>
              
              {templates.length > 0 ? (
                <div className="flex flex-wrap gap-2 mb-4">
                  {templates.map(t => (
                    <div key={t.id} className="flex items-center bg-slate-100 dark:bg-slate-700 rounded-full pl-3 pr-1 py-1">
                      <button 
                        onClick={() => handleLoadTemplate(t)}
                        className="text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 mr-2"
                        title="Cargar plantilla"
                      >
                        {t.name}
                      </button>
                      <button 
                        onClick={() => handleDeleteTemplate(t.id)}
                        className="p-1 text-slate-400 hover:text-red-500 rounded-full hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
                        title="Eliminar plantilla"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">No hay plantillas guardadas.</p>
              )}

              {isSavingTemplate ? (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input 
                    type="text" 
                    value={newTemplateName}
                    onChange={e => setNewTemplateName(e.target.value)}
                    placeholder="Nombre..."
                    className="flex-1 px-3 py-2 sm:py-1.5 text-sm border border-slate-300 dark:border-slate-600 bg-transparent rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                    autoFocus
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveTemplate()}
                  />
                  <div className="flex gap-2">
                    <button type="button" onClick={handleSaveTemplate} className="flex-1 sm:flex-none px-3 py-2 sm:py-1.5 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700">Guardar</button>
                    <button type="button" onClick={() => setIsSavingTemplate(false)} className="flex-1 sm:flex-none px-3 py-2 sm:py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium rounded-lg hover:bg-slate-300 dark:hover:bg-slate-600">Cancelar</button>
                  </div>
                </div>
              ) : (
                <button 
                  type="button"
                  onClick={() => setIsSavingTemplate(true)}
                  className="text-sm text-indigo-600 dark:text-indigo-400 font-medium flex items-center gap-1 hover:text-indigo-700 dark:hover:text-indigo-300"
                >
                  <Save className="w-4 h-4" /> Guardar perfil actual
                </button>
              )}
            </div>

            {/* Formulario Principal */}
            <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 transition-colors">
              <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
                <User className="w-5 h-5 text-indigo-500" />
                Perfil del Cliente
              </h2>
              
              <form onSubmit={generateRoutine} className="space-y-4 sm:space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Scale className="w-4 h-4 text-slate-400" /> Peso (kg)
                    </label>
                    <input
                      type="number"
                      value={peso}
                      onChange={(e) => setPeso(e.target.value ? Number(e.target.value) : '')}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-transparent rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                      placeholder="Ej. 75"
                      required min="30" max="300"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Ruler className="w-4 h-4 text-slate-400" /> Talla (cm)
                    </label>
                    <input
                      type="number"
                      value={talla}
                      onChange={(e) => setTalla(e.target.value ? Number(e.target.value) : '')}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-transparent rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                      placeholder="Ej. 175"
                      required min="100" max="250"
                    />
                  </div>
                </div>

                {imc !== null && (
                  <div className="bg-indigo-50 dark:bg-indigo-900/30 p-3 rounded-lg flex justify-between items-center border border-indigo-100 dark:border-indigo-800">
                    <span className="text-sm font-medium text-indigo-900 dark:text-indigo-200">IMC Calculado:</span>
                    <span className="text-lg font-bold text-indigo-700 dark:text-indigo-400">{imc}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Activity className="w-4 h-4 text-slate-400" /> Nivel
                    </label>
                    <select
                      value={nivel}
                      onChange={(e) => setNivel(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-transparent rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                    >
                      <option value="Principiante" className="dark:bg-slate-800">Principiante</option>
                      <option value="Intermedio" className="dark:bg-slate-800">Intermedio</option>
                      <option value="Experto" className="dark:bg-slate-800">Experto</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <User className="w-4 h-4 text-slate-400" /> Cuerpo
                    </label>
                    <select
                      value={tipoCuerpo}
                      onChange={(e) => setTipoCuerpo(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-transparent rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                    >
                      <option value="Ectomorfo" className="dark:bg-slate-800">Ectomorfo</option>
                      <option value="Mesomorfo" className="dark:bg-slate-800">Mesomorfo</option>
                      <option value="Endomorfo" className="dark:bg-slate-800">Endomorfo</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Target className="w-4 h-4 text-slate-400" /> Objetivo
                  </label>
                  <select
                    value={objetivo}
                    onChange={(e) => setObjetivo(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-transparent rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                  >
                    <option value="Perder grasa" className="dark:bg-slate-800">Perder grasa</option>
                    <option value="Ganar masa muscular" className="dark:bg-slate-800">Ganar masa muscular</option>
                    <option value="Recomposición corporal" className="dark:bg-slate-800">Recomposición corporal</option>
                    <option value="Mantenimiento y salud" className="dark:bg-slate-800">Mantenimiento y salud</option>
                    <option value="Aumento de fuerza" className="dark:bg-slate-800">Aumento de fuerza</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Utensils className="w-4 h-4 text-slate-400" /> Alimentación
                  </label>
                  <select
                    value={alimentacion}
                    onChange={(e) => setAlimentacion(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-transparent rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                  >
                    <option value="Omnívora" className="dark:bg-slate-800">Omnívora</option>
                    <option value="Vegetariana" className="dark:bg-slate-800">Vegetariana</option>
                    <option value="Vegana" className="dark:bg-slate-800">Vegana</option>
                    <option value="Keto" className="dark:bg-slate-800">Keto</option>
                    <option value="Ayuno Intermitente" className="dark:bg-slate-800">Ayuno Intermitente</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Dumbbell className="w-4 h-4 text-slate-400" /> Equipamiento
                  </label>
                  <select
                    value={equipamiento}
                    onChange={(e) => setEquipamiento(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-transparent rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                  >
                    <option value="Gimnasio completo" className="dark:bg-slate-800">Gimnasio completo</option>
                    <option value="Solo mancuernas" className="dark:bg-slate-800">Solo mancuernas</option>
                    <option value="En casa / Peso corporal" className="dark:bg-slate-800">En casa / Peso corporal</option>
                    <option value="Bandas elásticas" className="dark:bg-slate-800">Bandas elásticas</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-slate-400" /> Días/sem
                    </label>
                    <input
                      type="number"
                      value={dias}
                      onChange={(e) => setDias(e.target.value ? Number(e.target.value) : '')}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-transparent rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                      placeholder="Ej. 3" required min="1" max="7"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-slate-400" /> Tiempo
                    </label>
                    <select
                      value={tiempo}
                      onChange={(e) => setTiempo(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-transparent rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                    >
                      <option value="30 min" className="dark:bg-slate-800">30 min</option>
                      <option value="45 min" className="dark:bg-slate-800">45 min</option>
                      <option value="60 min" className="dark:bg-slate-800">60 min</option>
                      <option value="+90 min" className="dark:bg-slate-800">+90 min</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-slate-400" /> Lesiones (Opcional)
                  </label>
                  <textarea
                    value={lesiones}
                    onChange={(e) => setLesiones(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-transparent rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all resize-none"
                    placeholder="Ej. Dolor en rodilla derecha..."
                    rows={2}
                  />
                </div>

                {error && (
                  <div className="p-3 bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 text-sm rounded-lg border border-red-200 dark:border-red-800">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed mt-6"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Generando Plan...
                    </>
                  ) : (
                    <>
                      <Dumbbell className="w-5 h-5" />
                      Generar Rutina Personalizada
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>

          {/* Resultados */}
          <div className="lg:col-span-8 print:col-span-12">
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700 min-h-[400px] lg:min-h-[600px] flex flex-col overflow-hidden transition-colors">
              {!routineData && !loading ? (
                <div className="flex-1 flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 p-8 py-12 sm:py-20 print:hidden">
                  <div className="w-20 h-20 bg-slate-100 dark:bg-slate-700 rounded-full flex items-center justify-center mb-4">
                    <Dumbbell className="w-10 h-10 text-slate-300 dark:text-slate-500" />
                  </div>
                  <p className="text-lg font-medium text-slate-500 dark:text-slate-400 mb-2">Completa el perfil para generar una rutina</p>
                  <p className="text-sm text-center max-w-md">
                    La inteligencia artificial analizará los datos biométricos y objetivos para crear un plan de entrenamiento y nutrición a medida.
                  </p>
                </div>
              ) : loading ? (
                <div className="flex-1 flex flex-col items-center justify-center text-indigo-500 dark:text-indigo-400 p-8 py-20 print:hidden">
                  <Loader2 className="w-12 h-12 animate-spin mb-4" />
                  <p className="text-lg font-medium animate-pulse">Analizando perfil y diseñando rutina...</p>
                </div>
              ) : routineData ? (
                <>
                  {/* Header / Tabs (Screen Only) */}
                  <div className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
                    <div className="flex overflow-x-auto hide-scrollbar gap-2 pb-2 sm:pb-0">
                      <button 
                        onClick={() => setActiveTab('analisis')}
                        className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap flex items-center gap-2 transition-colors ${activeTab === 'analisis' ? 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700'}`}
                      >
                        <User className="w-4 h-4" /> Análisis
                      </button>
                      <button 
                        onClick={() => setActiveTab('nutricion')}
                        className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap flex items-center gap-2 transition-colors ${activeTab === 'nutricion' ? 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700'}`}
                      >
                        <Utensils className="w-4 h-4" /> Nutrición
                      </button>
                      <button 
                        onClick={() => setActiveTab('entrenamiento')}
                        className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap flex items-center gap-2 transition-colors ${activeTab === 'entrenamiento' ? 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700'}`}
                      >
                        <Dumbbell className="w-4 h-4" /> Rutina
                      </button>
                      <button 
                        onClick={() => setActiveTab('recuperacion')}
                        className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap flex items-center gap-2 transition-colors ${activeTab === 'recuperacion' ? 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700'}`}
                      >
                        <Battery className="w-4 h-4" /> Recuperación
                      </button>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button 
                        onClick={() => setShowPdfPreview(true)}
                        disabled={isGeneratingPdf}
                        className="px-4 py-2 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium rounded-lg hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Imprimir o guardar como PDF"
                      >
                        {isGeneratingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                        {isGeneratingPdf ? 'Generando...' : 'PDF / Imprimir'}
                      </button>
                      <button 
                        onClick={handleDownloadExcel}
                        className="px-4 py-2 bg-emerald-600 dark:bg-emerald-700 text-white text-sm font-medium rounded-lg hover:bg-emerald-700 dark:hover:bg-emerald-600 transition-colors flex items-center justify-center gap-2"
                      >
                        <FileSpreadsheet className="w-4 h-4" /> Excel
                      </button>
                    </div>
                  </div>

                  {/* Content Area (Screen) */}
                  <div className="p-5 sm:p-6 md:p-8 flex-1 overflow-y-auto print:hidden">
                    {activeTab === 'analisis' && (
                      <div className="space-y-6">
                        <div className="bg-emerald-50 dark:bg-emerald-900/20 p-4 rounded-xl border border-emerald-100 dark:border-emerald-800/50 flex items-center justify-between">
                          <span className="text-emerald-800 dark:text-emerald-200 font-medium">Peso Ideal Recomendado:</span>
                          <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{routineData.pesoIdeal}</span>
                        </div>
                        <div className="prose prose-sm sm:prose-base prose-slate dark:prose-invert prose-indigo max-w-none markdown-body">
                          <ReactMarkdown>{routineData.analisis}</ReactMarkdown>
                        </div>
                      </div>
                    )}
                    
                    {activeTab === 'nutricion' && (
                      <div>
                        {/* Macros Cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
                          <div className="bg-indigo-50 dark:bg-indigo-900/20 p-4 rounded-xl border border-indigo-100 dark:border-indigo-800/50 text-center">
                            <div className="text-sm text-indigo-600 dark:text-indigo-400 font-medium mb-1">Calorías</div>
                            <div className="text-2xl font-bold text-indigo-900 dark:text-indigo-100">{routineData.macros.calorias}</div>
                            <div className="text-xs text-indigo-500 dark:text-indigo-400">kcal/día</div>
                          </div>
                          <div className="bg-rose-50 dark:bg-rose-900/20 p-4 rounded-xl border border-rose-100 dark:border-rose-800/50 text-center">
                            <div className="text-sm text-rose-600 dark:text-rose-400 font-medium mb-1">Proteína</div>
                            <div className="text-2xl font-bold text-rose-900 dark:text-rose-100">{routineData.macros.proteina}</div>
                            <div className="text-xs text-rose-500 dark:text-rose-400">gramos</div>
                          </div>
                          <div className="bg-amber-50 dark:bg-amber-900/20 p-4 rounded-xl border border-amber-100 dark:border-amber-800/50 text-center">
                            <div className="text-sm text-amber-600 dark:text-amber-400 font-medium mb-1">Carbos</div>
                            <div className="text-2xl font-bold text-amber-900 dark:text-amber-100">{routineData.macros.carbohidratos}</div>
                            <div className="text-xs text-amber-500 dark:text-amber-400">gramos</div>
                          </div>
                          <div className="bg-emerald-50 dark:bg-emerald-900/20 p-4 rounded-xl border border-emerald-100 dark:border-emerald-800/50 text-center">
                            <div className="text-sm text-emerald-600 dark:text-emerald-400 font-medium mb-1">Grasas</div>
                            <div className="text-2xl font-bold text-emerald-900 dark:text-emerald-100">{routineData.macros.grasas}</div>
                            <div className="text-xs text-emerald-500 dark:text-emerald-400">gramos</div>
                          </div>
                        </div>
                        <div className="prose prose-sm sm:prose-base prose-slate dark:prose-invert prose-indigo max-w-none markdown-body mb-8">
                          <ReactMarkdown>{routineData.nutricion}</ReactMarkdown>
                        </div>

                        {routineData.dietaMensual && routineData.dietaMensual.length > 0 && (
                          <div className="space-y-8 mt-8">
                            <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-700 pb-2">Plan de Alimentación Mensual (Estilo Sonora)</h3>
                            {routineData.dietaMensual.map((semana, sIdx) => (
                              <div key={sIdx} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
                                <div className="bg-amber-50 dark:bg-amber-900/20 border-b border-amber-100 dark:border-amber-800/50 px-4 py-3 sm:px-6 sm:py-4">
                                  <h4 className="text-lg font-bold text-amber-900 dark:text-amber-100">{semana.semana}</h4>
                                  <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">{semana.enfoque}</p>
                                </div>
                                <div className="p-4 sm:p-6 space-y-6">
                                  {semana.dias.map((dia, dIdx) => (
                                    <div key={dIdx} className="border-l-4 border-amber-400 dark:border-amber-600 pl-4">
                                      <h5 className="font-bold text-slate-800 dark:text-slate-200 mb-3">{dia.dia}</h5>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                        {dia.comidas.map((comida, cIdx) => (
                                          <div key={cIdx} className="bg-slate-50 dark:bg-slate-700/30 p-3 rounded-lg border border-slate-100 dark:border-slate-700/50">
                                            <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mb-1">{comida.tipo}</div>
                                            <div className="font-medium text-slate-900 dark:text-slate-100 text-sm mb-1">{comida.platillo}</div>
                                            <div className="text-xs text-slate-600 dark:text-slate-400">{comida.detalles}</div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {activeTab === 'recuperacion' && (
                      <div className="prose prose-sm sm:prose-base prose-slate dark:prose-invert prose-indigo max-w-none markdown-body">
                        <ReactMarkdown>{routineData.recuperacion}</ReactMarkdown>
                      </div>
                    )}

                    {activeTab === 'entrenamiento' && (
                      <div className="space-y-8">
                        {routineData.entrenamiento.map((dia, idx) => (
                          <div key={idx} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm">
                            <div className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 px-4 py-3 sm:px-6 sm:py-4">
                              <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">{dia.dia}</h3>
                              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{dia.descripcion}</p>
                            </div>
                            <div className="p-0 sm:p-2">
                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                  <thead className="bg-slate-50/50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400">
                                    <tr>
                                      <th className="px-4 py-3 font-medium w-12 text-center">✓</th>
                                      <th className="px-4 py-3 font-medium">Ejercicio</th>
                                      <th className="px-4 py-3 font-medium">Series</th>
                                      <th className="px-4 py-3 font-medium">Reps</th>
                                      <th className="px-4 py-3 font-medium">Descanso</th>
                                      <th className="px-4 py-3 font-medium hidden sm:table-cell">Notas</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                                    {dia.ejercicios.map((ej, eIdx) => {
                                      const isCompleted = completedExercises[`${idx}-${eIdx}`];
                                      return (
                                        <motion.tr 
                                          key={eIdx}
                                          initial={false}
                                          animate={{ 
                                            backgroundColor: isCompleted ? 'rgba(16, 185, 129, 0.05)' : 'transparent',
                                            opacity: isCompleted ? 0.6 : 1
                                          }}
                                          transition={{ duration: 0.3 }}
                                          className="hover:bg-slate-50/50 dark:hover:bg-slate-700/30 transition-colors"
                                        >
                                          <td className="px-4 py-3 text-center">
                                            <motion.button
                                              whileTap={{ scale: 0.8 }}
                                              onClick={() => toggleExercise(idx, eIdx)}
                                              className={`p-1 rounded-full transition-colors ${isCompleted ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-600 hover:text-indigo-500'}`}
                                            >
                                              {isCompleted ? <CheckCircle2 className="w-6 h-6" /> : <Circle className="w-6 h-6" />}
                                            </motion.button>
                                          </td>
                                          <td className={`px-4 py-3 font-medium transition-all duration-300 ${isCompleted ? 'text-slate-500 line-through' : 'text-slate-900 dark:text-slate-200'}`}>
                                            {ej.nombre}
                                            <div className="sm:hidden text-xs text-slate-500 dark:text-slate-400 mt-1">{ej.notas}</div>
                                          </td>
                                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">{ej.series}</td>
                                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">{ej.repeticiones}</td>
                                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">{ej.descanso}</td>
                                          <td className="px-4 py-3 text-slate-500 dark:text-slate-400 hidden sm:table-cell">{ej.notas}</td>
                                        </motion.tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Print Only View (Shows all content sequentially) */}
                  <div ref={printRef} className="hidden print:block print:absolute print:left-0 print:top-0 print:w-full print:bg-white print:text-black">
                    <PrintContent />
                  </div>
                </>
              ) : null}
            </div>
          </div>
          
        </div>
      </main>
    </div>
  );
}
