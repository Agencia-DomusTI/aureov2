import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Ticker from './components/Ticker';
import About from './components/About';
import ParallaxBand from './components/ParallaxBand';
import Services from './components/Services';
import Contact from './components/Contact';
import Footer from './components/Footer';
import FloatingWhatsApp from './components/FloatingWhatsApp';
import ChatAssistant from './components/ChatAssistant';
import AdminPanel from './pages/AdminPanel';
import Confirmacion from './pages/Confirmacion';

function PublicSite() {
  return (
    <div className="App">
      <Navbar />
      <main>
        <Hero />
        <Ticker />
        <About />
        <ParallaxBand />
        <Services />
        <Contact />
      </main>
      <ChatAssistant />
      <FloatingWhatsApp />
      <Footer />
    </div>
  );
}

function App() {
  const isAdmin = window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/');

  if (isAdmin) {
    return <AdminPanel />;
  }

  if (window.location.pathname === '/confirmacion') return <Confirmacion />;

  return <PublicSite />;
}

export default App;
