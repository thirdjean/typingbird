import { GoogleGenerativeAI } from '@google/generative-ai';
import { NextRequest, NextResponse } from 'next/server';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

export async function POST(request: NextRequest) {
  try {
    const { transcript, previousSuggestions } = await request.json() as {
      transcript: string;
      previousSuggestions: string[];
    };

    if (!transcript || transcript.trim().length === 0) {
      console.log('[analyze] Empty transcript, skipping');
      return NextResponse.json({ hasSuggestion: false });
    }

    console.log('[analyze] Transcript received:', transcript.slice(0, 100));
    console.log('[analyze] Previous suggestions:', previousSuggestions);

    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

    const prompt = `你是一隻正在幫忙記錄的奇異鳥助手。你一邊聽使用者說話一邊用打字機打逐字稿。
你會在心裡默默觀察，只在發現真正的問題時才冒出想法泡泡。

請檢查：
1. 首次出現的專有名詞或縮寫，聽眾可能不懂
2. 前後邏輯矛盾或跳躍（突然換主題沒有過渡）
3. 數字或時間點模糊（例如「之前」「很多」）

回傳格式（嚴格 JSON，不要加 markdown code block）：
- 沒有問題：{"hasSuggestion": false}
- 有問題：{"hasSuggestion": true, "message": "用口語化的一句話提醒，像是奇異鳥的內心OS"}

語氣範例：「嗯？XXX 是什麼呀？」「等等，剛剛好像跳過了什麼...」「好有趣！不過聽眾可能會想知道更多細節」

不要重複之前已經提醒過的內容。
之前的提醒：${JSON.stringify(previousSuggestions)}

使用者目前的逐字稿：
${transcript}`;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text().trim();

    console.log('[analyze] Gemini raw response:', responseText);

    // Try to parse JSON from the response, handling potential markdown code blocks
    let jsonStr = responseText;
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      jsonStr = jsonMatch[0];
    }

    const parsed = JSON.parse(jsonStr);
    console.log('[analyze] Parsed result:', parsed);

    return NextResponse.json({
      hasSuggestion: parsed.hasSuggestion === true,
      message: parsed.message || '',
    });
  } catch (err) {
    console.error('[analyze] Error:', err);
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (errorMsg.includes('429')) {
      return NextResponse.json({ hasSuggestion: false, error: 'API 配額已用完，請稍後再試' });
    }
    return NextResponse.json({ hasSuggestion: false });
  }
}
