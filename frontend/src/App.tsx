import { Routes, Route } from "react-router-dom";
import Batch from "./pages/Batch";

function App() {
  return (
    <Routes>
      <Route path="/batch/:id" element={<Batch />} />
    </Routes>
  );
}

export default App;