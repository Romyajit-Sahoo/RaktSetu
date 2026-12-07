import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n from '../i18n';
import { AppRoutes } from '../App';
import AudioButton from '../components/voice/AudioButton';
import MicButton from '../components/voice/MicButton';

function renderAt(initialEntry) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AppRoutes />
      </MemoryRouter>
    </I18nextProvider>
  );
}

describe('Phase 7 AI Voice, Photo Slip & Helper Mode', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    vi.restoreAllMocks();
    await i18n.changeLanguage('en');
  });

  it('extracts known voice fields, asks only missing questions, and highlights low-confidence cards on A7', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('/ai/transcribe')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: { text: 'Need O+ at AIIMS Bhubaneswar', provider: 'mock-stt', confidence: 0.9 },
          }),
        };
      }
      if (String(url).includes('/ai/extract')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: {
              fields: {
                bloodGroup: 'O+',
                component: null,
                units: 2,
                hospital: 'AIIMS Bhubaneswar',
                location: null,
              },
              missing: ['component'],
              nextQuestion: 'component',
              confidence: 0.72,
              lowConfidenceFields: ['hospital'],
            },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: [] }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/request');
    fireEvent.click(screen.getByRole('button', { name: /Speak/i }));
    expect(
      screen.getByRole('heading', { name: /Tell us what blood you need/i })
    ).toBeInTheDocument();

    // Tapping mic in jsdom (no MediaRecorder) triggers mock blob -> transcribe -> extract
    fireEvent.click(screen.getByRole('button', { name: /Press and speak/i }));

    // Skips bloodGroup & units & hospital, goes directly to missing 'component' question!
    expect(await screen.findByRole('heading', { name: /Which blood type/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Red cells \(PRBC\)/i }));

    // Advances straight to A7 confirmation with low-confidence "Please check" highlight
    expect(await screen.findByRole('heading', { name: /Is this correct/i })).toBeInTheDocument();
    expect(screen.getByText('O+')).toBeInTheDocument();
    expect(screen.getByText(/Please check/i)).toBeInTheDocument();
  });

  it('shows S5 AI unavailable fallback and switches to buttons when AI provider returns 502', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: false,
        error: { code: 'AI_PROVIDER_ERROR', message: 'Provider down', details: [] },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/request');
    fireEvent.click(screen.getByRole('button', { name: /Speak/i }));
    fireEvent.click(screen.getByRole('button', { name: /Press and speak/i }));

    expect(
      await screen.findByText(/Voice is not working now\. Please use buttons\./i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /Use buttons instead/i })[0]);
    expect(screen.getByRole('heading', { name: /Which blood group/i })).toBeInTheDocument();
  });

  it('shows failed state with retry on 422 AI_LOW_CONFIDENCE and no_permission when mic is denied', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: false,
        error: { code: 'AI_LOW_CONFIDENCE', message: 'Unclear', details: [] },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/request');
    fireEvent.click(screen.getByRole('button', { name: /Speak/i }));
    fireEvent.click(screen.getByRole('button', { name: /Press and speak/i }));

    expect(await screen.findByText(/We could not understand clearly/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try again/i })).toBeInTheDocument();

    // Simulate browser MediaRecorder + denied mic permission
    vi.stubGlobal('MediaRecorder', vi.fn());
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue(new Error('Permission denied')),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /Press and speak/i }));
    expect(await screen.findByText(/Microphone permission is off/i)).toBeInTheDocument();

    delete navigator.mediaDevices;
    delete globalThis.MediaRecorder;
  });

  it('reads doctor slip photo (A6) into A7 confirmation', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: {
          fields: {
            bloodGroup: 'A+',
            component: 'platelets',
            units: 1,
            hospital: 'Synthetic Hospital Patia',
            location: 'Bhubaneswar',
          },
          missing: [],
          nextQuestion: null,
          confidence: 0.84,
          lowConfidenceFields: [],
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/request');
    fireEvent.click(screen.getByRole('button', { name: /Photo of doctor's slip/i }));
    expect(
      screen.getByRole('heading', { name: /Photo of the doctor's slip/i })
    ).toBeInTheDocument();

    const fileInput = document.querySelector('input[type="file"]');
    const sampleFile = new File(['slip-bytes'], 'slip.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [sampleFile] } });

    expect(await screen.findByRole('heading', { name: /Is this correct/i })).toBeInTheDocument();
    expect(screen.getByText('A+')).toBeInTheDocument();
    expect(screen.getByText('Platelets')).toBeInTheDocument();
  });

  it('captures Helper mode (A10) consent and includes submittedBy in POST /requests', async () => {
    const fetchMock = vi.fn(async (url, init) => {
      if (String(url).includes('/hospitals/search')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: [
              {
                hospitalId: 'h_1',
                name: 'Synthetic Hospital Bhubaneswar Central',
                location: { type: 'Point', coordinates: [85.8256, 20.2588] },
              },
            ],
          }),
        };
      }
      if (String(url).endsWith('/requests') && init?.method === 'POST') {
        return {
          ok: true,
          status: 201,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            success: true,
            data: { requestId: 'r_helper_1', trackingToken: 'tok_helper_1234567890' },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: [] }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAt('/request');
    fireEvent.click(screen.getByRole('button', { name: /Helper fills for me/i }));
    expect(screen.getByRole('heading', { name: /Helper mode/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Helper name/i), {
      target: { value: 'Synthetic ASHA Helper' },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    fireEvent.click(screen.getByRole('button', { name: /🩸 B\+$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Whole blood/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Synthetic Hospital/i }));
    fireEvent.click(screen.getByRole('button', { name: /Yes, this is correct/i }));

    const districtSelects = screen.getAllByLabelText(/Or choose district/i);
    fireEvent.change(districtSelects[1], { target: { value: 'khordha' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue/i }));

    fireEvent.change(screen.getByLabelText(/Phone number/i), { target: { value: '9000000099' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Send request/i }));

    expect(await screen.findByRole('heading', { name: /Request sent/i })).toBeInTheDocument();

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(
        ([u, opts]) => String(u).endsWith('/requests') && opts?.method === 'POST'
      );
      expect(postCall).toBeDefined();
      const body = JSON.parse(postCall[1].body);
      expect(body.createdVia).toBe('helper');
      expect(body.submittedBy).toMatchObject({
        type: 'helper',
        helperName: 'Synthetic ASHA Helper',
        helperRole: 'asha',
        patientAgreed: true,
      });
    });
  });

  it('renders MicButton listening (stop + waveform) and working states (T7.8)', async () => {
    const stopTrack = vi.fn();
    let recorderInstance;
    const MockMediaRecorder = vi.fn().mockImplementation(() => {
      recorderInstance = {
        state: 'recording',
        ondataavailable: null,
        onstop: null,
        start: vi.fn(),
        stop: vi.fn(() => {
          recorderInstance.state = 'inactive';
          if (recorderInstance.onstop) recorderInstance.onstop();
        }),
      };
      return recorderInstance;
    });
    vi.stubGlobal('MediaRecorder', MockMediaRecorder);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: stopTrack }],
        }),
      },
    });

    const onAudioCaptured = vi.fn();
    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <MicButton state="ready" onAudioCaptured={onAudioCaptured} />
      </I18nextProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Press and speak/i }));
    expect(await screen.findByText(/Listening\.\.\./i)).toBeInTheDocument();
    const stopButtons = screen.getAllByRole('button', { name: 'Stop' });
    expect(stopButtons).toHaveLength(2);
    fireEvent.click(stopButtons[1]);

    expect(onAudioCaptured).toHaveBeenCalledTimes(1);
    expect(stopTrack).toHaveBeenCalledTimes(1);

    rerender(
      <I18nextProvider i18n={i18n}>
        <MicButton state="working" onAudioCaptured={onAudioCaptured} />
      </I18nextProvider>
    );
    expect(screen.getByText(/Understanding\.\.\./i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Press and speak/i })).toBeDisabled();

    delete navigator.mediaDevices;
    delete globalThis.MediaRecorder;
  });

  it('plays pre-recorded clip and falls back to SpeechSynthesis in or, hi, and en (T7.11)', async () => {
    const speakMock = vi.fn((utterance) => {
      if (typeof utterance.onend === 'function') {
        utterance.onend();
      }
    });
    const cancelMock = vi.fn();
    const MockUtterance = vi.fn().mockImplementation((utteranceText) => ({
      text: utteranceText,
      lang: '',
      rate: 1,
      onend: null,
      onerror: null,
    }));

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { speak: speakMock, cancel: cancelMock },
    });
    vi.stubGlobal('SpeechSynthesisUtterance', MockUtterance);

    const playedUrls = [];
    const MockAudio = vi.fn().mockImplementation((src) => {
      playedUrls.push(src);
      return {
        pause: vi.fn(),
        onended: null,
        onerror: null,
        play: vi.fn().mockRejectedValue(new Error('No clip')),
      };
    });
    vi.stubGlobal('Audio', MockAudio);

    await i18n.changeLanguage('or');
    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <AudioButton text="O+ blood needed" audioKey="method" />
      </I18nextProvider>
    );

    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(speakMock).toHaveBeenCalledTimes(1));
    expect(playedUrls[0]).toBe('/audio/or/method.mp3');
    expect(MockUtterance.mock.results[0].value.lang).toBe('or-IN');

    await i18n.changeLanguage('hi');
    rerender(
      <I18nextProvider i18n={i18n}>
        <AudioButton text="O+ रक्त चाहिए" />
      </I18nextProvider>
    );
    fireEvent.click(screen.getByRole('button'));
    expect(speakMock).toHaveBeenCalledTimes(2);
    expect(MockUtterance.mock.results[1].value.lang).toBe('hi-IN');

    await i18n.changeLanguage('en');
    rerender(
      <I18nextProvider i18n={i18n}>
        <AudioButton text="Please confirm" />
      </I18nextProvider>
    );
    fireEvent.click(screen.getByRole('button'));
    expect(speakMock).toHaveBeenCalledTimes(3);
    expect(MockUtterance.mock.results[2].value.lang).toBe('en-IN');

    delete window.speechSynthesis;
    delete globalThis.SpeechSynthesisUtterance;
    delete globalThis.Audio;
  });
});
