import React from "react";
import { Link } from "react-router-dom";

export const NotFoundPage: React.FC = () => {
  return (
    <div>
      <h1>404</h1>
      Page not found
      <p>Sorry, we couldn't find the page you're looking for.</p>
      <div>
        <Link to="/">Go back home</Link>
      </div>
    </div>
  );
};

export default NotFoundPage;
